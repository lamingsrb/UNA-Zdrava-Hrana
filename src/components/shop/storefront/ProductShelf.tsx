'use client'

// Polica: naslov, veza ka celoj listi i vodoravni red kartica. Na telefonu se prevlači prstom, na
// širokom ekranu pomera strelicama. Skrol ostaje unutar reda.
import { useReducedMotion } from 'framer-motion'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import Link from 'next/link'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { PublicProduct } from '@/lib/shop/types'
import { ProductCard, type ProductCardScope } from './ProductCard'

export interface ProductShelfProps {
  id: string
  title: string
  products: PublicProduct[]
  href?: string | null
  scope?: ProductCardScope
  eagerCount?: number
  /** polovina širine strane na širokom ekranu: tri kartice umesto šest */
  half?: boolean
  className?: string
}

export function ProductShelf({ id, title, products, href, scope = 'featured', eagerCount = 0, half = false, className = '' }: ProductShelfProps) {
  const reduce = useReducedMotion()
  const rail = useRef<HTMLUListElement>(null)
  const [edges, setEdges] = useState({ start: true, end: false })

  const update = useCallback(() => {
    const el = rail.current
    if (!el) return
    const start = el.scrollLeft <= 4
    const end = el.scrollLeft + el.clientWidth >= el.scrollWidth - 4
    setEdges((prev) => (prev.start === start && prev.end === end ? prev : { start, end }))
  }, [])

  useEffect(() => {
    const el = rail.current
    if (!el) return
    update()
    el.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)
    return () => {
      el.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
    }
  }, [update, products.length])

  const move = (direction: 1 | -1) => {
    const el = rail.current
    if (el) el.scrollBy({ left: direction * Math.max(240, el.clientWidth * 0.85), behavior: reduce ? 'auto' : 'smooth' })
  }

  if (!products.length) return null
  const arrow =
    'flex h-10 w-10 items-center justify-center rounded-full bg-white text-forest-900 ring-1 ring-forest-900/10 transition-colors hover:bg-leaf-50 disabled:cursor-default disabled:opacity-35 disabled:hover:bg-white'

  return (
    <section id={id} aria-labelledby={`${id}-naslov`} className={`scroll-mt-24 ${className}`}>
      <div className="flex items-center justify-between gap-3">
        <h2 id={`${id}-naslov`} className="min-w-0 truncate font-display text-xl font-semibold text-forest-900 lg:text-[26px]">
          {title}
        </h2>
        <div className="flex shrink-0 items-center gap-2">
          {href ? (
            <Link href={href} prefetch={false} className="-mr-2 inline-flex h-11 items-center rounded-full px-2 font-sans text-sm font-bold text-leaf-700 hover:text-leaf-800 lg:mr-2">
              Sve
              <span className="sr-only">: {title}</span>
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          ) : null}
          <div className={`hidden gap-2 ${edges.start && edges.end ? '' : 'lg:flex'}`}>
            <button type="button" className={arrow} onClick={() => move(-1)} disabled={edges.start} aria-label={`Prethodno: ${title}`}>
              <ChevronLeft className="h-5 w-5" aria-hidden="true" />
            </button>
            <button type="button" className={arrow} onClick={() => move(1)} disabled={edges.end} aria-label={`Sledeće: ${title}`}>
              <ChevronRight className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
      <ul ref={rail} className="shop-rail mt-2 snap-x snap-proximity gap-3 pb-1 lg:mt-4 lg:gap-4">
        {products.map((product, index) => (
          <li key={product.id} className={`w-[40vw] max-w-[172px] shrink-0 snap-start sm:max-w-[190px] lg:max-w-none ${half ? 'lg:w-[calc((100%-2rem)/3)]' : 'lg:w-[calc((100%-5rem)/6)]'}`}>
            <ProductCard product={product} scope={scope} eager={index < eagerCount} />
          </li>
        ))}
      </ul>
    </section>
  )
}
