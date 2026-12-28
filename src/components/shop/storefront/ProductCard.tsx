'use client'

// Kartica artikla: pločica sa slikom ili crtežom, cena, naziv i dugme „+" koje se u mestu pretvara u
// birač količine. Cela kartica vodi na stranu artikla (razvučeni link), a kontrole su iznad njega.
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { Plus } from 'lucide-react'
import Link from 'next/link'
import { useCallback, useMemo, useRef, useState, type MouseEvent } from 'react'
import { useToast } from '@/components/admin/ui'
import { ProductImage } from '@/components/shop/ui/ProductImage'
import { addToCart, getCartQuantity, removeFromCart, setCartQuantity, useCart } from '@/lib/shop/cart-store'
import { formatRsd, keepUnits } from '@/lib/shop/format'
import { tagLabel } from '@/lib/shop/tags'
import type { PublicProduct } from '@/lib/shop/types'
import { productUrl } from '@/lib/shop/urls'
import { flyToCart } from './fly-to-cart'
import { basePriceLabel, discountPercent } from './labels'
import { rememberProduct } from './product-registry'
import { qtyRules } from './qty'
import { QuantityStepper } from './QuantityStepper'

/** Isti artikal može da stoji i na polici i u listi, pa svako mesto ima svoje oznake za testove. */
export type ProductCardScope = 'grid' | 'featured' | 'related'

const TEST_IDS: Record<ProductCardScope, { card: string; add: string; qty: string }> = {
  grid: { card: 'shop-product-card', add: 'shop-add-to-cart', qty: 'shop-qty' },
  featured: { card: 'shop-featured-card', add: 'shop-featured-add', qty: 'shop-featured-qty' },
  related: { card: 'shop-related-card', add: 'shop-related-add', qty: 'shop-related-qty' },
}

export interface ProductCardProps {
  product: PublicProduct
  scope?: ProductCardScope
  /** prve kartice u kadru učitavaju sliku odmah */
  eager?: boolean
}

export function ProductCard({ product, scope = 'grid', eager = false }: ProductCardProps) {
  const reduce = useReducedMotion()
  const toast = useToast()
  const lines = useCart()
  const ids = TEST_IDS[scope]
  const rules = useMemo(() => qtyRules(product), [product])
  const line = lines.filter((l) => l.productId === product.id)[0]
  const inCart = line ? line.quantity : 0
  const soldOut = product.stockStatus === 'nema'
  const discount = discountPercent(product.price, product.compareAtPrice)

  const [focusTarget, setFocusTarget] = useState<'stepper' | null>(null)
  const focusAdd = useRef(false)
  // Posle uklanjanja iz korpe fokus se vraća na „+" čim se dugme ponovo prikaže.
  const addRef = useCallback((node: HTMLButtonElement | null) => {
    if (node && focusAdd.current) {
      focusAdd.current = false
      node.focus({ preventScroll: true })
    }
  }, [])

  const onAdd = (event: MouseEvent<HTMLButtonElement>) => {
    const source = event.currentTarget
    rememberProduct(product)
    const before = getCartQuantity(product.id)
    addToCart(product.id, rules.min)
    if (getCartQuantity(product.id) <= before) {
      toast.warning('Korpa je puna', 'U korpi može biti najviše 50 različitih artikala.')
      return
    }
    setFocusTarget('stepper')
    flyToCart(source)
  }

  const onQty = (next: number) => {
    if (next <= 0) {
      focusAdd.current = true
      removeFromCart(product.id)
    } else {
      setCartQuantity(product.id, next)
    }
  }

  const swap = reduce ? { duration: 0 } : { duration: 0.16 }
  const base = basePriceLabel(product)
  const note = product.unit === 'kg' ? 'cena po kg' : base || product.brand || (product.tags[0] ? tagLabel(product.tags[0]) : '')

  return (
    <article data-testid={ids.card} data-product-id={product.id} className="group relative flex h-full flex-col">
      <div className="relative">
        <ProductImage
          imageId={product.imageId}
          name={product.name}
          tone={product.categoryTone}
          icon={product.categoryIcon}
          unit={product.unit}
          brand={product.brand}
          variant="t"
          eager={eager}
          className={`aspect-square w-full rounded-[22px] ${soldOut ? 'opacity-55 grayscale' : ''}`}
          imgClassName="object-cover transition-transform duration-500 group-hover:scale-[1.04] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
        />
        <div className="pointer-events-none absolute left-2 top-2 flex flex-col items-start gap-1">
          {discount !== null ? (
            <span className="rounded-full bg-rose-600 px-2 py-0.5 font-sans text-xs font-extrabold text-white">
              <span className="sr-only">Akcija </span>−{discount}%
            </span>
          ) : null}
          {product.stockStatus === 'malo' ? (
            <span className="rounded-full bg-white/90 px-2 py-0.5 font-sans text-[11px] font-bold text-amber-800">Još malo</span>
          ) : null}
          {product.pickupOnly ? (
            <span className="rounded-full bg-white/90 px-2 py-0.5 font-sans text-[11px] font-bold text-sky-800">Samo u radnji</span>
          ) : null}
        </div>

        <div className="absolute inset-x-1.5 bottom-1.5 z-10 flex h-11 justify-end">
          {soldOut ? (
            <button
              type="button"
              disabled
              className="h-9 cursor-not-allowed self-end rounded-full bg-white/90 px-3 font-sans text-xs font-bold text-forest-800/70"
            >
              Trenutno nema
            </button>
          ) : (
            <AnimatePresence mode="wait" initial={false}>
              {inCart > 0 ? (
                <motion.div
                  key="kolicina"
                  initial={{ opacity: 0, scaleX: 0.4 }}
                  animate={{ opacity: 1, scaleX: 1 }}
                  exit={{ opacity: 0, scaleX: 0.4 }}
                  transition={swap}
                  style={{ originX: 1 }}
                  className="w-full"
                >
                  <QuantityStepper
                    value={inCart}
                    rules={rules}
                    onChange={onQty}
                    label={product.name}
                    allowRemove
                    size="sm"
                    testIdPrefix={ids.qty}
                    focusOnMount={focusTarget === 'stepper'}
                    onFocused={() => setFocusTarget(null)}
                    className="flex w-full shadow-soft"
                  />
                </motion.div>
              ) : (
                <motion.button
                  key="dodaj"
                  ref={addRef}
                  type="button"
                  onClick={onAdd}
                  initial={{ opacity: 0, scale: 0.6 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.6 }}
                  transition={swap}
                  whileTap={reduce ? undefined : { scale: 0.88 }}
                  aria-label={`Dodaj u korpu: ${product.name}`}
                  data-testid={ids.add}
                  className="flex h-11 w-11 items-center justify-center rounded-full bg-leaf-700 text-white shadow-soft transition-colors hover:bg-leaf-800"
                >
                  <Plus className="h-[22px] w-[22px]" strokeWidth={2.6} aria-hidden="true" />
                </motion.button>
              )}
            </AnimatePresence>
          )}
        </div>
      </div>

      <div className="flex flex-1 flex-col px-1 pt-2">
        <p className="flex flex-wrap items-baseline gap-x-1.5 font-sans">
          <span className={`text-[17px] font-extrabold leading-tight tracking-tight tabular-nums ${discount !== null ? 'text-rose-700' : 'text-forest-900'}`}>
            {formatRsd(product.price)}
          </span>
          {discount !== null && product.compareAtPrice !== null ? (
            <s className="text-xs font-semibold text-forest-800/50">
              <span className="sr-only">Prethodna cena: </span>
              {formatRsd(product.compareAtPrice)}
            </s>
          ) : null}
        </p>
        <h3 className="mt-0.5 font-sans text-sm font-semibold leading-snug text-forest-900">
          <Link href={productUrl(product.slug)} prefetch={false} className="line-clamp-2 rounded after:absolute after:inset-0 after:rounded-[22px] after:content-['']">
            {keepUnits(product.name)}
          </Link>
        </h3>
        {note ? <p className="mt-0.5 truncate font-sans text-xs text-forest-800/60">{note}</p> : null}
      </div>
    </article>
  )
}
