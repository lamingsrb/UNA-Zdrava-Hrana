'use client'

import { Plus, Sparkles } from 'lucide-react'
import Link from 'next/link'
import { useEffect, useState } from 'react'
import { ProductImage } from '@/components/shop/ui/ProductImage'
import { api } from '@/lib/shop/api-client'
import { addToCart, CART_MAX_LINES, getCartQuantity, useCart } from '@/lib/shop/cart-store'
import { formatRsd, unitSuffix } from '@/lib/shop/format'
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
    <section aria-label="Preporuke za korpu" data-testid="cart-add-ons" className="rounded-2xl border border-leaf-200 bg-leaf-50 p-3 sm:p-4">
      <h2 className="flex items-center gap-2 font-sans text-sm font-extrabold text-forest-900">
        <Sparkles size={16} className="text-leaf-700" aria-hidden="true" /> Još nešto uz vašu korpu?
      </h2>
      <ul className="mt-2 divide-y divide-leaf-200">
        {result.products.slice(0, 3).map(product => (
          <li key={product.id} className="flex min-w-0 items-center gap-2.5 py-2">
            <ProductImage
              imageId={product.imageId}
              name={product.name}
              tone={product.categoryTone}
              icon={product.categoryIcon}
              compact
              variant="t"
              className="h-12 w-12 shrink-0 overflow-hidden rounded-xl"
            />
            <div className="min-w-0 flex-1">
              <Link
                href={productUrl(product.slug)}
                onClick={onNavigate}
                className="line-clamp-2 text-sm font-semibold leading-tight text-forest-900 hover:underline"
              >
                {product.name}
              </Link>
              <p className="mt-1 text-xs font-bold text-leaf-800">{formatRsd(product.price)} {unitSuffix(product.unit)}</p>
            </div>
            <button
              type="button"
              aria-label={`Dodajte ${product.name} u korpu`}
              className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-leaf-700 text-cream-50 transition-colors hover:bg-leaf-800"
              onClick={() => {
                if (getCartQuantity(product.id) > 0) return
                rememberProduct(product)
                addToCart(product.id, qtyRules(product).min)
              }}
            >
              <Plus size={17} aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}
