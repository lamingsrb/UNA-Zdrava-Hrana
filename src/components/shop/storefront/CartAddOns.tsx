'use client'

import { Plus } from 'lucide-react'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { ProductImage } from '@/components/shop/ui/ProductImage'
import { api } from '@/lib/shop/api-client'
import { addToCart, CART_MAX_LINES, getCartQuantity, useCart } from '@/lib/shop/cart-store'
import { formatRsd, keepUnits, unitSuffix } from '@/lib/shop/format'
import type { PublicProduct } from '@/lib/shop/types'
import { productUrl } from '@/lib/shop/urls'
import { rememberProduct } from './product-registry'
import { qtyRules } from './qty'

export function CartAddOns({ courier, onNavigate }: { courier: boolean; onNavigate?: () => void }) {
  const cart = useCart()
  const ids = cart.map(line => line.productId).sort((a, b) => a - b).join(',')
  const [result, setResult] = useState<{ key: string; products: PublicProduct[] } | null>(null)
  const key = (courier ? 'courier:' : 'pickup:') + ids

  useEffect(() => {
    if (ids.length === 0) return
    const controller = new AbortController()
    void api<PublicProduct[]>('/api/prodavnica/preporuke', {
      body: { ids: ids.split(',').map(Number), courier },
      signal: controller.signal,
    }).then(products => {
      if (!controller.signal.aborted) setResult({ key, products })
    }).catch(() => {})
    return () => controller.abort()
  }, [ids, courier, key])

  if (!result || result.key !== key || !result.products.length || cart.length >= CART_MAX_LINES) return null
  return (
    <section aria-label="Preporuke za korpu" data-testid="cart-add-ons">
      <h2 className="font-sans text-sm font-extrabold text-forest-900">Još nešto uz to?</h2>
      <ul className="-mx-4 mt-2 flex gap-2.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:-mx-5 sm:px-5 [&::-webkit-scrollbar]:hidden">
        {result.products.slice(0, 6).map((product) => (
          <li key={product.id} className="flex w-[232px] shrink-0 items-center gap-2.5 rounded-2xl bg-white p-2 ring-1 ring-forest-900/[0.07]">
            <ProductImage
              imageId={product.imageId}
              name={product.name}
              tone={product.categoryTone}
              icon={product.categoryIcon}
              unit={product.unit}
              compact
              variant="t"
              className="h-12 w-12 shrink-0 rounded-xl"
            />
            <div className="min-w-0 flex-1">
              <Link href={productUrl(product.slug)} replace onClick={onNavigate} className="line-clamp-2 font-sans text-[13px] font-semibold leading-tight text-forest-900">
                {keepUnits(product.name)}
              </Link>
              <p className="mt-0.5 font-sans text-xs font-extrabold tabular-nums text-forest-900">
                {formatRsd(product.price)} <span className="font-semibold text-forest-800/60">{unitSuffix(product.unit)}</span>
              </p>
            </div>
            <button
              type="button"
              aria-label={`Dodajte ${product.name} u korpu`}
              className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-leaf-700 text-white transition-colors hover:bg-leaf-800"
              onClick={() => {
                if (getCartQuantity(product.id) > 0) return
                rememberProduct(product)
                addToCart(product.id, qtyRules(product).min)
              }}
            >
              <Plus className="h-5 w-5" strokeWidth={2.5} aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
