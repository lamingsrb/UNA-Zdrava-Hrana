// Mreža kartica artikala. Kartice stoje odmah na mestu (bez pojavljivanja pri skrolu), da lista ne
// treperi dok kupac brzo prelistava.
import type { PublicProduct } from '@/lib/shop/types'
import { GRID_CLASS } from './grid-class'
import { ProductCard, type ProductCardScope } from './ProductCard'

export interface ProductGridProps {
  products: PublicProduct[]
  scope?: ProductCardScope
  layout?: keyof typeof GRID_CLASS
  /** koliko prvih kartica učitava sliku odmah (ostale lenjo) */
  eagerCount?: number
  className?: string
  label?: string
}

export function ProductGrid({ products, scope = 'grid', layout = 'full', eagerCount = 4, className = '', label }: ProductGridProps) {
  return (
    <ul aria-label={label} className={`${GRID_CLASS[layout]} ${className}`}>
      {products.map((product, index) => (
        <li key={product.id} className="min-w-0">
          <ProductCard product={product} scope={scope} eager={index < eagerCount} />
        </li>
      ))}
    </ul>
  )
}
