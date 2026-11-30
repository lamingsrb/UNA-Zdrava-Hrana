'use client'

// Mreža kartica artikala: 2 kolone na telefonu, 3 na tabletu, 4 na širokom ekranu.
// Kartice se pojavljuju postepeno dok ulaze u kadar (bez pomeranja kada korisnik traži manje pokreta).
import { motion, useReducedMotion } from 'framer-motion'
import type { PublicProduct } from '@/lib/shop/types'
import { ProductCard, type ProductCardScope } from './ProductCard'
import { REVEAL_INITIAL, REVEAL_VIEWPORT, REVEAL_VISIBLE, revealTransition } from './reveal'

export interface ProductGridProps {
  products: PublicProduct[]
  scope?: ProductCardScope
  /** koliko prvih kartica učitava sliku odmah (ostale lenjo) */
  eagerCount?: number
  className?: string
  label?: string
}

export function ProductGrid({ products, scope = 'grid', eagerCount = 4, className = '', label }: ProductGridProps) {
  const reduce = useReducedMotion()
  return (
    <ul aria-label={label} className={`grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 xl:grid-cols-4 ${className}`}>
      {products.map((product, index) => (
        <motion.li
          key={product.id}
          className="min-w-0"
          initial={REVEAL_INITIAL}
          whileInView={REVEAL_VISIBLE}
          viewport={REVEAL_VIEWPORT}
          transition={revealTransition(reduce, index)}
        >
          <ProductCard product={product} scope={scope} eager={index < eagerCount} />
        </motion.li>
      ))}
    </ul>
  )
}
