'use client'

// Red "Izdvajamo": vodoravni niz kartica sa dugmadima za pomeranje (od tableta naviše).
// Na telefonu se prevlači prstom; skrol ostaje unutar reda, pa stranica nema vodoravni skrol.
import { motion, useReducedMotion } from 'framer-motion'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { PublicProduct } from '@/lib/shop/types'
import { ProductCard } from './ProductCard'
import { REVEAL_INITIAL, REVEAL_VIEWPORT, REVEAL_VISIBLE, revealTransition } from './reveal'

export interface FeaturedRowProps {
  products: PublicProduct[]
  title?: string
  subtitle?: string
  id?: string
}

export function FeaturedRow({
  products,
  title = 'Izdvajamo',
  subtitle = 'Izbor iz naše ponude koji vredi pogledati.',
  id = 'izdvajamo',
}: FeaturedRowProps) {
  const reduce = useReducedMotion()
  const scroller = useRef<HTMLUListElement>(null)
  const [edges, setEdges] = useState({ start: true, end: false })

  const update = useCallback(() => {
    const el = scroller.current
    if (!el) return
    const start = el.scrollLeft <= 4
    const end = el.scrollLeft + el.clientWidth >= el.scrollWidth - 4
    setEdges((prev) => (prev.start === start && prev.end === end ? prev : { start, end }))
  }, [])

  useEffect(() => {
    const el = scroller.current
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
    const el = scroller.current
    if (!el) return
    el.scrollBy({ left: direction * Math.max(240, el.clientWidth * 0.85), behavior: reduce ? 'auto' : 'smooth' })
  }

  if (!products.length) return null
  const titleId = `${id}-naslov`
  const arrow =
    'flex h-11 w-11 items-center justify-center rounded-full bg-paper text-forest-900 shadow-soft ring-1 ring-cream-200 transition-colors hover:bg-cream-200 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-paper'

  return (
    <section id={id} aria-labelledby={titleId} className="scroll-mt-40">
      <div className="flex items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="font-sans text-xs font-bold uppercase tracking-widest text-leaf-700">Preporuka</p>
          <h2 id={titleId} className="mt-1.5 font-display text-2xl font-semibold text-forest-900 sm:text-3xl">
            {title}
          </h2>
          {subtitle ? <p className="mt-1 font-sans text-sm text-forest-800/75">{subtitle}</p> : null}
        </div>
        <div className="hidden shrink-0 gap-2 sm:flex">
          <button type="button" className={arrow} onClick={() => move(-1)} disabled={edges.start} aria-label="Prethodni proizvodi">
            <ChevronLeft className="h-5 w-5" aria-hidden="true" />
          </button>
          <button type="button" className={arrow} onClick={() => move(1)} disabled={edges.end} aria-label="Sledeći proizvodi">
            <ChevronRight className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>
      </div>

      <ul
        ref={scroller}
        className="-mx-5 mt-5 flex snap-x snap-mandatory scroll-px-5 gap-3 overflow-x-auto px-5 pb-4 pt-1 [scrollbar-width:none] sm:-mx-8 sm:scroll-px-8 sm:gap-4 sm:px-8 lg:-mx-10 lg:scroll-px-10 lg:px-10 [&::-webkit-scrollbar]:hidden"
      >
        {products.map((product, index) => (
          <motion.li
            key={product.id}
            className="w-[46%] min-w-[150px] shrink-0 snap-start sm:w-[31%] lg:w-[23.5%] xl:w-[18.8%]"
            initial={REVEAL_INITIAL}
            whileInView={REVEAL_VISIBLE}
            viewport={REVEAL_VIEWPORT}
            transition={revealTransition(reduce, index, 5)}
          >
            <ProductCard product={product} scope="featured" />
          </motion.li>
        ))}
      </ul>
    </section>
  )
}
