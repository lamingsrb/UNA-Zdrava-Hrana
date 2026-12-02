'use client'

// Mreža kategorija na početnoj strani prodavnice: ikonica u boji kategorije, naziv i broj proizvoda.
import { motion, useReducedMotion } from 'framer-motion'
import { ArrowRight } from 'lucide-react'
import Link from 'next/link'
import { CategoryIcon } from '@/components/shop/ui/CategoryIcon'
import { toneClasses } from '@/components/shop/ui/tones'
import type { PublicCategory } from '@/lib/shop/types'
import { categoryUrl } from '@/lib/shop/urls'
import { productCountLabel } from './labels'
import { REVEAL_INITIAL, REVEAL_VIEWPORT, REVEAL_VISIBLE, revealTransition } from './reveal'

export type GridCategory = Pick<PublicCategory, 'id' | 'slug' | 'name' | 'icon' | 'tone' | 'productCount'>

export function CategoryGrid({ categories, className = '' }: { categories: GridCategory[]; className?: string }) {
  const reduce = useReducedMotion()
  return (
    <ul className={`grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 lg:grid-cols-4 xl:grid-cols-6 ${className}`}>
      {categories.map((category, index) => {
        const tone = toneClasses(category.tone)
        return (
          <motion.li
            key={category.id}
            className="min-w-0"
            initial={REVEAL_INITIAL}
            whileInView={REVEAL_VISIBLE}
            viewport={REVEAL_VIEWPORT}
            transition={revealTransition(reduce, index, 6)}
          >
            <Link
              href={categoryUrl(category.slug)} prefetch={false}
              data-testid="shop-category-card"
              className={`group relative flex h-full min-h-[112px] flex-col justify-between overflow-hidden rounded-3xl border border-cream-200 bg-paper p-3.5 shadow-soft transition-[transform,box-shadow] duration-300 hover:-translate-y-1 hover:shadow-lift motion-reduce:transition-none motion-reduce:hover:translate-y-0 sm:p-4`}
            >
              <span
                aria-hidden="true"
                className={`pointer-events-none absolute -right-8 -top-8 h-24 w-24 rounded-full opacity-70 blur-2xl transition-opacity group-hover:opacity-100 ${tone.soft}`}
              />
              <span
                className={`relative flex h-11 w-11 items-center justify-center rounded-2xl ${tone.soft} ${tone.icon} ring-1 ${tone.ring} transition-transform duration-300 group-hover:scale-110 motion-reduce:transition-none motion-reduce:group-hover:scale-100`}
              >
                <CategoryIcon icon={category.icon} className="h-5 w-5" />
              </span>
              <span className="relative mt-3 block">
                <span className="line-clamp-2 font-sans text-sm font-bold leading-snug text-forest-900 sm:text-[15px]">
                  {category.name}
                </span>
                <span className="mt-1 flex items-center justify-between gap-2 font-sans text-xs font-semibold text-forest-800/65">
                  {productCountLabel(category.productCount)}
                  <ArrowRight
                    className="h-3.5 w-3.5 shrink-0 text-leaf-700 opacity-0 transition-[opacity,transform] duration-300 group-hover:translate-x-0.5 group-hover:opacity-100 group-focus-visible:opacity-100 motion-reduce:transition-none"
                    aria-hidden="true"
                  />
                </span>
              </span>
            </Link>
          </motion.li>
        )
      })}
    </ul>
  )
}
