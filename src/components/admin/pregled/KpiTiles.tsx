'use client'

// Pet glavnih brojeva Pregleda: poručeno, porudžbine, prosečna korpa, prodato artikala i kupci, uz promenu
// prema prethodnom periodu i mini-grafikon. Nepoznato je crtica, nikad nula.
import type { ReactNode } from 'react'
import { ADMIN } from '@/components/admin/ui'
import type { AdminStats, KpiValue } from '@/lib/shop/admin/stats'
import { formatNumber, formatRsd } from '@/lib/shop/format'
import { AnimatedNumber, DeltaPill, Sparkline } from './primitives'
import { periodOption } from './format'

interface TileDef {
  key: 'revenue' | 'orders' | 'aov' | 'items' | 'customers'
  label: string
  kpi: KpiValue
  format: (n: number) => string
  spark: number[]
  footer?: ReactNode
  wide?: boolean
  /** na telefonu ostaju tri broja, da grafikon stane na isti ekran */
  desk?: boolean
}

function rsd(n: number): string {
  return formatRsd(Math.round(n))
}

function whole(n: number): string {
  return formatNumber(Math.round(n))
}

export function KpiTiles({ data }: { data: AdminStats }) {
  const { kpis, series } = data
  const option = periodOption(data.period)

  const tiles: TileDef[] = [
    {
      key: 'revenue',
      label: 'Poručeno',
      kpi: kpis.revenue,
      format: rsd,
      footer: `Isporučeno: ${rsd(data.delivered)}`,
      spark: series.map((p) => p.revenue),
      wide: true,
    },
    {
      key: 'orders',
      label: 'Porudžbine',
      kpi: kpis.orders,
      format: whole,
      spark: series.map((p) => p.orders),
    },
    {
      key: 'aov',
      label: 'Prosečna korpa',
      kpi: kpis.aov,
      format: rsd,
      spark: series.map((p) => (p.orders > 0 ? p.revenue / p.orders : 0)),
    },
    {
      key: 'items',
      label: 'Prodato artikala',
      kpi: kpis.items,
      format: whole,
      spark: series.map((p) => p.items),
      desk: true,
    },
    {
      key: 'customers',
      label: 'Kupci',
      kpi: kpis.customers,
      format: whole,
      spark: series.map((p) => p.customers),
      desk: true,
      footer:
        kpis.customers.current !== null && kpis.customers.current > 0 ? (
          <span>
            {formatNumber(kpis.customers.newCount)} novih · {formatNumber(kpis.customers.returningCount)} ponovo
          </span>
        ) : null,
    },
  ]

  return (
    <section aria-label={`Glavni brojevi, ${option.long}`} className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-5">
      {tiles.map((tile) => (
        <div key={tile.key} data-testid={`admin-kpi-${tile.key}`} className={`${ADMIN.card} flex min-w-0 flex-col px-4 py-3 sm:p-5 ${tile.wide ? 'col-span-2 lg:col-span-1' : ''} ${tile.desk ? 'max-sm:hidden' : ''}`}>
          <div className="flex min-h-[26px] items-center justify-between gap-2">
            <p className="truncate text-sm font-semibold text-forest-900/65">{tile.label}</p>
            <DeltaPill delta={tile.kpi.delta} />
          </div>
          <AnimatedNumber
            value={tile.kpi.current}
            format={tile.format}
            className="mt-0.5 block truncate text-[24px] font-extrabold leading-tight tracking-tight tabular-nums text-forest-900 sm:text-[26px]"
          />
          <p className="mt-1 min-h-[1.25rem] truncate text-[13px] text-forest-900/55 max-sm:hidden">
            {tile.footer || (tile.kpi.previous !== null ? `Pre: ${tile.format(tile.kpi.previous)}` : '')}
          </p>
          <Sparkline values={tile.spark} className="mt-2 hidden h-8 w-full lg:block" />
        </div>
      ))}
    </section>
  )
}
