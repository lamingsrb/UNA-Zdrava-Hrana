'use client'

// „Hvala" na vrhu strane za praćenje, samo za novu porudžbinu u prvih 30 minuta.
// Listići se razlete jednom pri otvaranju; uz smanjene animacije sve je odmah mirno na mestu.
import { motion, useReducedMotion } from 'framer-motion'
import { Check, Leaf } from 'lucide-react'
import { useEffect, useState } from 'react'
import { orderCodeLabel } from '@/lib/shop/format'
import type { DeliveryMethod } from '@/lib/shop/types'

const LEAF_COUNT = 14
const LEAVES = Array.from({ length: LEAF_COUNT }, (_, i) => {
  const angle = (i / LEAF_COUNT) * Math.PI * 2 + (i % 2 ? 0.18 : -0.1)
  const distance = i % 3 === 0 ? 132 : i % 2 ? 86 : 108
  return {
    x: Math.round(Math.cos(angle) * distance),
    y: Math.round(Math.sin(angle) * distance * 0.72),
    rotate: (i % 2 ? 1 : -1) * (120 + i * 18),
    size: i % 3 === 0 ? 'h-5 w-5' : 'h-4 w-4',
    color: i % 4 === 0 ? 'text-honey-300' : i % 3 === 0 ? 'text-white' : 'text-leaf-300',
    delay: 0.14 + (i % 4) * 0.05,
  }
})

export function OrderSuccessHero({ firstName, code, method }: { firstName: string; code: number; method: DeliveryMethod }) {
  const reduceMotion = useReducedMotion()
  // server ne zna da li kupac traži mirne prikaze, pa se listići dodaju tek u pregledaču
  const [burst, setBurst] = useState(false)
  useEffect(() => setBurst(!reduceMotion), [reduceMotion])
  const name = firstName.trim()

  return (
    <motion.section
      data-testid="order-success"
      aria-labelledby="order-success-title"
      initial={reduceMotion ? false : { opacity: 0, scale: 0.97 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
      className="relative mb-3 overflow-hidden rounded-[28px] bg-leaf-700 px-5 py-6 text-center text-white sm:mb-4 sm:py-10"
    >
      <span className="relative mx-auto flex h-16 w-16 items-center justify-center">
        {burst
          ? LEAVES.map((leaf, i) => (
              <motion.span
                key={i}
                aria-hidden="true"
                className={`pointer-events-none absolute left-1/2 top-1/2 -ml-2 -mt-2 ${leaf.color}`}
                initial={{ x: 0, y: 0, scale: 0.2, opacity: 0, rotate: 0 }}
                animate={{ x: leaf.x, y: leaf.y, scale: [0.2, 1.1, 0.9], opacity: [0, 1, 0], rotate: leaf.rotate }}
                transition={{ duration: 1.5, delay: leaf.delay, ease: [0.16, 1, 0.3, 1] }}
              >
                <Leaf className={leaf.size} />
              </motion.span>
            ))
          : null}
        <motion.span
          initial={reduceMotion ? false : { scale: 0.4, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 260, damping: 16, delay: 0.05 }}
          className="relative flex h-16 w-16 items-center justify-center rounded-full bg-white text-leaf-700"
        >
          <Check className="h-8 w-8" strokeWidth={3} aria-hidden="true" />
        </motion.span>
      </span>
      <h2 id="order-success-title" className="mt-4 font-display text-[28px] font-semibold leading-tight sm:text-4xl">
        {name ? `Hvala, ${name}!` : 'Hvala vam!'}
      </h2>
      <p className="mx-auto mt-1.5 max-w-md font-sans text-[15px] leading-relaxed text-white/90 sm:text-base">
        Porudžbina <strong className="font-extrabold text-white">{orderCodeLabel(code)}</strong> je stigla do nas. Plaćate{' '}
        {method === 'kurir' ? 'kuriru, kada donese paket' : 'u radnji, kada dođete po nju'}.
      </p>
    </motion.section>
  )
}
