'use client'

// Kartica artikla u izlogu. Prvi dodir na "Dodaj" stavlja minimalnu količinu u korpu, a dugme
// postaje birač količine vezan za korpu (minus na minimumu uklanja artikal).
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { MapPin, Plus } from 'lucide-react'
import Link from 'next/link'
import { useCallback, useMemo, useRef, useState, type MouseEvent } from 'react'
import { useToast } from '@/components/admin/ui'
import { ProductImage } from '@/components/shop/ui/ProductImage'
import { addToCart, getCartQuantity, removeFromCart, setCartQuantity, useCart } from '@/lib/shop/cart-store'
import { formatRsd } from '@/lib/shop/format'
import { tagLabel } from '@/lib/shop/tags'
import type { PublicProduct } from '@/lib/shop/types'
import { productUrl } from '@/lib/shop/urls'
import { discountPercent } from './labels'
import { flyToCart } from './fly-to-cart'
import { rememberProduct } from './product-registry'
import { qtyRules } from './qty'
import { QuantityStepper } from './QuantityStepper'

export type ProductCardScope = 'grid' | 'featured' | 'related'

const TEST_IDS: Record<ProductCardScope, { card: string; add: string; qty: string }> = {
  grid: { card: 'shop-product-card', add: 'shop-add-to-cart', qty: 'shop-qty' },
  featured: { card: 'shop-featured-card', add: 'shop-featured-add', qty: 'shop-featured-qty' },
  related: { card: 'shop-related-card', add: 'shop-related-add', qty: 'shop-related-qty' },
}

export interface ProductCardProps {
  product: PublicProduct
  /** grid = glavna lista; featured/related = redovi sa sopstvenim data-testid oznakama */
  scope?: ProductCardScope
  /** prve kartice u kadru učitavaju sliku odmah */
  eager?: boolean
}

export function ProductCard({ product, scope = 'grid', eager = false }: ProductCardProps) {
  const reduce = useReducedMotion()
  const toast = useToast()
  const lines = useCart()
  const ids = TEST_IDS[scope]
  const rules = useMemo(
    () => qtyRules(product),
    [product],
  )
  const line = lines.find((l) => l.productId === product.id)
  const inCart = line ? line.quantity : 0
  const soldOut = product.stockStatus === 'nema'
  const discount = discountPercent(product.price, product.compareAtPrice)
  const tags = product.tags.slice(0, 2)
  const isKg = product.unit === 'kg'

  const [focusTarget, setFocusTarget] = useState<'stepper' | null>(null)
  const focusAdd = useRef(false)
  // Posle uklanjanja iz korpe fokus se vraća na "Dodaj" čim se dugme ponovo montira
  // (AnimatePresence mode="wait" ga prikazuje tek kada birač količine izađe).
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

  const fade = reduce
    ? { initial: { opacity: 1 }, animate: { opacity: 1 }, exit: { opacity: 1 }, transition: { duration: 0 } }
    : {
        initial: { opacity: 0, scale: 0.92 },
        animate: { opacity: 1, scale: 1 },
        exit: { opacity: 0, scale: 0.92 },
        transition: { duration: 0.16 },
      }

  return (
    <article
      data-testid={ids.card}
      data-product-id={product.id}
      className="group relative flex h-full flex-col overflow-hidden rounded-3xl border border-cream-200 bg-paper shadow-soft transition-[transform,box-shadow] duration-300 focus-within:shadow-lift hover:-translate-y-1 hover:shadow-lift motion-reduce:transition-none motion-reduce:hover:translate-y-0"
    >
      <div className="relative">
        <ProductImage
          imageId={product.imageId}
          name={product.name}
          tone={product.categoryTone}
          icon={product.categoryIcon}
          variant="t"
          eager={eager}
          className={`aspect-square w-full ${soldOut ? 'opacity-60 grayscale' : ''}`}
          imgClassName="object-cover transition-transform duration-500 group-hover:scale-[1.04] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
        />
        <div className="pointer-events-none absolute left-2 top-2 flex flex-col items-start gap-1 sm:left-3 sm:top-3">
          {discount !== null ? (
            <span className="rounded-full bg-honey-400 px-2.5 py-1 font-sans text-xs font-extrabold text-forest-950 shadow-soft">
              Akcija −{discount}%
            </span>
          ) : null}
          {product.stockStatus === 'malo' ? (
            <span className="rounded-full bg-amber-100 px-2.5 py-1 font-sans text-xs font-bold text-amber-800 shadow-soft">
              Još malo
            </span>
          ) : null}
        </div>
        {soldOut ? (
          <span className="pointer-events-none absolute inset-x-2 bottom-2 rounded-full bg-forest-900/85 px-3 py-1.5 text-center font-sans text-xs font-bold text-cream-50 backdrop-blur-sm">
            Trenutno nema
          </span>
        ) : null}
      </div>

      <div className="flex flex-1 flex-col p-3 sm:p-4">
        {product.brand ? (
          <p className="truncate font-sans text-xs font-bold uppercase tracking-wider text-leaf-700">{product.brand}</p>
        ) : null}
        <h3 className="mt-0.5 min-h-[2.5rem] font-sans text-sm font-semibold leading-snug text-forest-900 sm:text-[15px]">
          <Link
            href={productUrl(product.slug)}
            prefetch={false}
            className="line-clamp-2 rounded-md after:absolute after:inset-0 after:rounded-3xl after:content-[''] hover:text-leaf-800"
          >
            {product.name}
          </Link>
        </h3>

        {tags.length || product.pickupOnly ? (
          <ul className="mt-2 flex flex-wrap gap-1" aria-label="Oznake">
            {product.pickupOnly ? (
              <li className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2 py-0.5 font-sans text-xs font-semibold text-sky-800 ring-1 ring-sky-100">
                <MapPin className="h-3 w-3" aria-hidden="true" />
                Samo u radnji
              </li>
            ) : null}
            {tags.map((tag) => (
              <li
                key={tag}
                className="rounded-full bg-leaf-50 px-2 py-0.5 font-sans text-xs font-semibold text-leaf-800 ring-1 ring-leaf-100"
              >
                {tagLabel(tag)}
              </li>
            ))}
          </ul>
        ) : null}

        <div className="mt-auto pt-3">
          <p className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
            <span className="font-display text-lg font-semibold leading-none text-forest-900 sm:text-xl">
              {formatRsd(product.price)}
            </span>
            {isKg ? <span className="font-sans text-xs font-bold text-forest-800/70">/ kg</span> : null}
            {discount !== null && product.compareAtPrice !== null ? (
              <s className="font-sans text-xs font-semibold text-forest-800/50">
                <span className="sr-only">Stara cena: </span>
                {formatRsd(product.compareAtPrice)}
              </s>
            ) : null}
          </p>
          {isKg ? <p className="mt-1 font-sans text-xs text-forest-800/60">cena po kg</p> : null}

          <div className="relative z-10 mt-3 min-h-[48px]">
            <AnimatePresence mode="wait" initial={false}>
              {soldOut ? (
                <motion.div key="sold" {...fade}>
                  <button
                    type="button"
                    disabled
                    className="flex h-12 w-full cursor-not-allowed items-center justify-center rounded-full bg-cream-200 px-3 font-sans text-sm font-bold text-forest-800/60"
                  >
                    Trenutno nema
                  </button>
                </motion.div>
              ) : inCart > 0 ? (
                <motion.div key="qty" {...fade}>
                  <QuantityStepper
                    value={inCart}
                    rules={rules}
                    onChange={onQty}
                    label={product.name}
                    allowRemove
                    testIdPrefix={ids.qty}
                    focusOnMount={focusTarget === 'stepper'}
                    onFocused={() => setFocusTarget(null)}
                    className="flex w-full"
                  />
                </motion.div>
              ) : (
                <motion.div key="add" {...fade}>
                  <motion.button
                    ref={addRef}
                    type="button"
                    onClick={onAdd}
                    whileTap={reduce ? undefined : { scale: 0.95 }}
                    aria-label={`Dodaj u korpu: ${product.name}`}
                    data-testid={ids.add}
                    className="flex h-12 w-full items-center justify-center gap-1.5 rounded-full bg-leaf-600 px-3 font-sans text-sm font-bold text-cream-50 shadow-soft transition-colors hover:bg-leaf-700 hover:shadow-glow-leaf"
                  >
                    <Plus className="h-4 w-4" aria-hidden="true" />
                    <span className="sm:hidden">Dodaj</span>
                    <span className="hidden sm:inline">Dodaj u korpu</span>
                  </motion.button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </article>
  )
}
