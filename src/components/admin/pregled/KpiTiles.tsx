'use client'

// Pet glavnih brojeva Pregleda: promet, porudžbine, prosečna korpa, prodato artikala i kupci.
// Broj odbrojava do vrednosti, uz promenu prema prethodnom periodu i mini-grafikon. Nepoznato = „—".
import { motion, useReducedMotion } from 'framer-motion'
import { Package, Receipt, ShoppingBag, Users, Wallet } from 'lucide-react'
import type { ReactNode } from 'react'
import type { AdminStats, KpiValue } from '@/lib/shop/admin/stats'
import { formatNumber, formatRsd } from '@/lib/shop/format'
import { EASE_OUT, AnimatedNumber, DeltaPill, Sparkline } from './primitives'
import { periodOption } from './format'

interface TileDef {
  key: 'revenue' | 'orders' | 'aov' | 'items' | 'customers'
  label: string
  icon: ReactNode
  kpi: KpiValue
  format: (n: number) => string
  spark: number[]
  footer?: ReactNode
  wide?: boolean
}

function rsd(n: number): string {
  return formatRsd(Math.round(n))
}

function whole(n: number): string {
  return formatNumber(Math.round(n))
}

export function KpiTiles({ data }: { data: AdminStats }) {
  const reduce = useReducedMotion()
  const { kpis, series } = data
  const option = periodOption(data.period)

  const tiles: TileDef[] = [
    {
      key: 'revenue',
      label: 'Promet',
      icon: <Wallet className="h-4 w-4" aria-hidden="true" />,
      kpi: kpis.revenue,
      format: rsd,
      spark: series.map((p) => p.revenue),
      wide: true,
    },
    {
      key: 'orders',
      label: 'Porudžbine',
      icon: <ShoppingBag className="h-4 w-4" aria-hidden="true" />,
      kpi: kpis.orders,
      format: whole,
      spark: series.map((p) => p.orders),
    },
    {
      key: 'aov',
      label: 'Prosečna korpa',
      icon: <Receipt className="h-4 w-4" aria-hidden="true" />,
      kpi: kpis.aov,
      format: rsd,
      spark: series.map((p) => (p.orders > 0 ? p.revenue / p.orders : 0)),
    },
    {
      key: 'items',
      label: 'Prodato artikala',
      icon: <Package className="h-4 w-4" aria-hidden="true" />,
      kpi: kpis.items,
      format: whole,
      spark: series.map((p) => p.items),
    },
    {
      key: 'customers',
      label: 'Kupci',
      icon: <Users className="h-4 w-4" aria-hidden="true" />,
      kpi: kpis.customers,
      format: whole,
      spark: series.map((p) => p.customers),
      footer:
        kpis.customers.current !== null && kpis.customers.current > 0 ? (
          <span>
            {formatNumber(kpis.customers.newCount)} novih · {formatNumber(kpis.customers.returningCount)} ponovo
          </span>
        ) : null,
    },
  ]

  return (
    <section aria-label={`Glavni brojevi — ${option.long}`} className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-5">
      {tiles.map((tile, i) => (
        <motion.div
          key={tile.key}
          data-testid={`admin-kpi-${tile.key}`}
          initial={reduce ? false : { opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: reduce ? 0 : 0.45, delay: reduce ? 0 : i * 0.05, ease: EASE_OUT }}
          className={`relative flex min-w-0 flex-col overflow-hidden rounded-3xl bg-forest-900/60 p-4 ring-1 ring-cream-100/10 sm:p-5 ${
            tile.wide ? 'col-span-2 lg:col-span-1' : ''
          }`}
        >
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-leaf-400/70 to-transparent"
          />
          <div className="flex items-center justify-between gap-2">
            <p className="flex min-w-0 items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-cream-200/60">
              <span className="text-leaf-300">{tile.icon}</span>
              <span className="truncate">{tile.label}</span>
            </p>
            <DeltaPill delta={tile.kpi.delta} />
          </div>
          <AnimatedNumber
            value={tile.kpi.current}
            format={tile.format}
            className="mt-3 block truncate font-display text-[26px] font-semibold leading-none tabular-nums text-cream-50 sm:text-[28px]"
          />
          <p className="mt-2 min-h-[1rem] truncate text-xs text-cream-200/55">
            {tile.footer ||
              (tile.kpi.previous !== null ? `Pre: ${tile.format(tile.kpi.previous)}` : `Za ${option.long}`)}
          </p>
          <Sparkline values={tile.spark} className="mt-3 h-9 w-full" />
        </motion.div>
      ))}
    </section>
  )
}
