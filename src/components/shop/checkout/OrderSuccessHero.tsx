'use client'

// „Hvala" na vrhu stranice praćenja — samo za novu porudžbinu u prvih 30 minuta.
// Listići se razlete jednom pri otvaranju; uz smanjene animacije sve je odmah mirno na mestu.
import { motion, useReducedMotion } from 'framer-motion'
import { CheckCircle2, Leaf, PackageCheck, ShieldCheck, Store, Truck } from 'lucide-react'
import { orderCodeLabel } from '@/lib/shop/format'
import type { DeliveryMethod } from '@/lib/shop/types'
import { site } from '@/lib/site'

const LEAF_COUNT = 12
const LEAVES = Array.from({ length: LEAF_COUNT }, (_, i) => {
  const angle = (i / LEAF_COUNT) * Math.PI * 2 + (i % 2 ? 0.18 : -0.1)
  const distance = i % 3 === 0 ? 118 : i % 2 ? 84 : 100
  return {
    x: Math.round(Math.cos(angle) * distance),
    y: Math.round(Math.sin(angle) * distance),
    rotate: (i % 2 ? 1 : -1) * (120 + i * 18),
    size: i % 3 === 0 ? 'h-5 w-5' : 'h-4 w-4',
    color: i % 4 === 0 ? 'text-honey-300' : i % 3 === 0 ? 'text-leaf-200' : 'text-leaf-400',
    delay: 0.18 + (i % 4) * 0.05,
  }
})

interface NextStep {
  icon: typeof Leaf
  title: string
  text: string
}

function nextSteps(method: DeliveryMethod, hasWeighted: boolean): NextStep[] {
  const weighed = hasWeighted
    ? ' Artikle na meru merimo pri pakovanju, pa konačan iznos vidite ovde čim porudžbina bude spakovana.'
    : ''
  if (method === 'kurir') {
    return [
      {
        icon: PackageCheck,
        title: 'Pripremamo i pakujemo',
        text: `Proveravamo artikle i pakujemo vašu porudžbinu.${weighed}`,
      },
      {
        icon: Truck,
        title: 'Šaljemo kurirom',
        text: 'Paket predajemo kurirskoj službi koja ga donosi na adresu koju ste uneli.',
      },
      {
        icon: ShieldCheck,
        title: 'Plaćate pouzećem',
        text: 'Iznos plaćate kuriru kada preuzmete paket — ništa se ne plaća unapred.',
      },
    ]
  }
  return [
    {
      icon: PackageCheck,
      title: 'Pripremamo i pakujemo',
      text: `Proveravamo artikle i pakujemo vašu porudžbinu.${weighed}`,
    },
    {
      icon: Store,
      title: 'Dođite kada je spremna',
      text: `Kada status na ovoj stranici pređe u „Spremna za preuzimanje", porudžbina vas čeka u radnji: ${site.address.street}, ${site.address.landmarkInline}.`,
    },
    {
      icon: ShieldCheck,
      title: 'Plaćate u radnji',
      text: 'Iznos plaćate pri preuzimanju — ništa se ne plaća unapred.',
    },
  ]
}

export function OrderSuccessHero({
  firstName,
  code,
  method,
  hasWeighted,
}: {
  firstName: string
  code: number
  method: DeliveryMethod
  hasWeighted: boolean
}) {
  const reduceMotion = useReducedMotion()
  const steps = nextSteps(method, hasWeighted)
  const name = firstName.trim()

  return (
    <motion.section
      data-testid="order-success"
      aria-labelledby="order-success-title"
      initial={reduceMotion ? false : { opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
      className="relative mb-6 overflow-hidden rounded-[2rem] bg-forest-900 px-5 py-9 text-cream-50 shadow-lift sm:mb-8 sm:px-10 sm:py-12"
    >
      <span aria-hidden="true" className="glow-blob -left-20 -top-24 h-64 w-64 bg-leaf-500/30" />
      <span aria-hidden="true" className="glow-blob -bottom-28 right-0 h-72 w-72 bg-honey-400/20" />

      <div className="relative grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:items-center lg:gap-12">
        <div className="text-center lg:text-left">
          <div className="relative mx-auto flex h-24 w-24 items-center justify-center lg:mx-0">
            {!reduceMotion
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
              transition={{ type: 'spring', stiffness: 260, damping: 18, delay: 0.05 }}
              className="relative flex h-24 w-24 items-center justify-center rounded-full bg-leaf-500 text-cream-50 shadow-glow-leaf ring-8 ring-leaf-500/20"
            >
              <CheckCircle2 className="h-12 w-12" strokeWidth={2.2} aria-hidden="true" />
            </motion.span>
          </div>

          <p className="eyebrow mt-7 text-xs text-honey-300">
            <span className="eyebrow-dot" aria-hidden="true" />
            Porudžbina je primljena
          </p>
          <h2
            id="order-success-title"
            className="mt-3 text-balance font-display text-3xl font-semibold leading-tight sm:text-4xl lg:text-5xl"
          >
            {name ? `Hvala, ${name}!` : 'Hvala vam!'}
          </h2>
          <p className="mx-auto mt-4 max-w-md font-sans text-base leading-relaxed text-cream-100/80 sm:text-lg lg:mx-0">
            Porudžbina <strong className="font-semibold text-cream-50">{orderCodeLabel(code)}</strong> je stigla do nas.
            Na ovoj stranici pratite svaki korak — status se osvežava sam.
          </p>
        </div>

        <div className="rounded-3xl bg-white/[0.06] p-5 ring-1 ring-white/10 backdrop-blur-sm sm:p-7">
          <h3 className="font-display text-xl font-semibold text-cream-50 sm:text-2xl">Šta sledi</h3>
          <ol className="mt-5 space-y-5">
            {steps.map((step, i) => {
              const Icon = step.icon
              return (
                <motion.li
                  key={step.title}
                  initial={reduceMotion ? false : { opacity: 0, x: 16 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.45, delay: reduceMotion ? 0 : 0.35 + i * 0.12, ease: [0.22, 1, 0.36, 1] }}
                  className="flex gap-4"
                >
                  <span className="relative flex h-11 w-11 flex-none items-center justify-center rounded-2xl bg-leaf-500/15 text-leaf-200 ring-1 ring-leaf-300/20">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                    <span
                      aria-hidden="true"
                      className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-honey-400 font-sans text-[11px] font-bold text-forest-950"
                    >
                      {i + 1}
                    </span>
                  </span>
                  <div className="min-w-0">
                    <p className="font-sans text-base font-semibold text-cream-50">{step.title}</p>
                    <p className="mt-1 font-sans text-sm leading-relaxed text-cream-100/75">{step.text}</p>
                  </div>
                </motion.li>
              )
            })}
          </ol>
        </div>
      </div>
    </motion.section>
  )
}
