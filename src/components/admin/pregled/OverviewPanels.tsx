'use client'

// Paneli Pregleda: danas, porudžbine u toku (prsten po statusima), upozorenja, najprodavaniji
// proizvodi, kategorije, gradovi i način isporuke, poslednje porudžbine. Grafikoni su ručni SVG.
import { motion, useReducedMotion } from 'framer-motion'
import { AlertTriangle, ArrowRight, Clock, MapPin, Store, Truck } from 'lucide-react'
import Link from 'next/link'
import { useState, type ReactNode } from 'react'
import { ADMIN, SegmentedControl } from '@/components/admin/ui'
import { adminTone } from '@/components/admin/katalog/shared'
import { CategoryIcon } from '@/components/shop/ui/CategoryIcon'
import { ProductImage } from '@/components/shop/ui/ProductImage'
import { StatusBadge } from '@/components/shop/ui/StatusBadge'
import type { AdminStats, StatsAlert, TopProduct } from '@/lib/shop/admin/stats'
import { formatNumber, formatQty, formatRsd, orderCodeLabel, timeAgo } from '@/lib/shop/format'
import { statusLabel } from '@/lib/shop/order-status'
import { BarList, EASE_OUT, SplitBar, type BarListItem } from './primitives'
import { DELIVERY_COLORS, PIPELINE_COLORS, PIPELINE_ORDER, ordersLabel, periodOption, type PipelineStatus } from './format'

const CARD = `relative min-w-0 overflow-hidden ${ADMIN.card} p-5 sm:p-6`

export function PanelTitle({
  id,
  eyebrow,
  title,
  action,
}: {
  id: string
  eyebrow?: string
  title: string
  action?: ReactNode
}) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div className="min-w-0">
        {eyebrow ? <p className="text-xs font-semibold uppercase tracking-wider text-cream-200/55">{eyebrow}</p> : null}
        <h2 id={id} className="font-display text-lg leading-snug text-cream-50 sm:text-xl">
          {title}
        </h2>
      </div>
      {action}
    </div>
  )
}

function EmptyNote({ children }: { children: ReactNode }) {
  return <p className="rounded-2xl bg-forest-950/40 px-4 py-6 text-center text-sm text-cream-200/55">{children}</p>
}

// ---------------------------------------------------------------- danas

export function TodayStrip({ data }: { data: AdminStats }) {
  const t = data.today
  const today = data.range.to
  const todayHref = `/admin/porudzbine?status=sve&od=${today}&do=${today}`
  const items: Array<{ key: string; label: string; value: string; href: string; attention?: boolean }> = [
    { key: 'orders', label: 'Porudžbine danas', value: formatNumber(t.orders), href: todayHref },
    { key: 'revenue', label: 'Promet danas', value: formatRsd(Math.round(t.revenue)), href: todayHref },
    {
      key: 'nova',
      label: 'Čeka preuzimanje',
      value: formatNumber(t.nova),
      href: '/admin/porudzbine?status=nova',
      attention: t.nova > 0,
    },
    { key: 'u_pripremi', label: 'Pakuje se', value: formatNumber(t.uPripremi), href: '/admin/porudzbine?status=u_pripremi' },
    {
      key: 'kurir',
      label: 'Spakovano za kurira',
      value: formatNumber(t.spakovanaKurir),
      href: '/admin/porudzbine?status=spakovana&nacin=kurir',
    },
    {
      key: 'radnja',
      label: 'Čeka kupca u radnji',
      value: formatNumber(t.spakovanaPreuzimanje),
      href: '/admin/porudzbine?status=spakovana&nacin=preuzimanje',
    },
  ]
  return (
    <section aria-label="Danas" className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 xl:grid-cols-6">
      {items.map((item) => (
        <Link
          key={item.key}
          href={item.href}
          className={`min-h-[64px] min-w-0 rounded-2xl px-4 py-3 ring-1 ring-inset transition ${ADMIN.focus} ${
            item.attention
              ? 'bg-honey-400/15 ring-honey-400/40 hover:bg-honey-400/20'
              : 'bg-forest-950/45 ring-cream-100/[0.08] hover:ring-cream-100/20'
          }`}
        >
          <span className="block truncate text-xs text-cream-200/60">{item.label}</span>
          <span
            className={`mt-0.5 block truncate font-display text-xl font-semibold tabular-nums ${
              item.attention ? 'text-honey-200' : 'text-cream-50'
            }`}
          >
            {item.value}
          </span>
        </Link>
      ))}
    </section>
  )
}

// ---------------------------------------------------------------- porudžbine u toku (prsten)

export function PipelinePanel({ data }: { data: AdminStats }) {
  const reduce = useReducedMotion()
  const p = data.pipeline
  let total = 0
  let nonEmpty = 0
  PIPELINE_ORDER.forEach((s) => {
    total += p[s]
    if (p[s] > 0) nonEmpty += 1
  })
  const size = 148
  const stroke = 16
  const center = size / 2
  const radius = (size - stroke) / 2
  const circumference = 2 * Math.PI * radius
  const gap = nonEmpty > 1 ? 3 : 0
  const segments: Array<{ status: PipelineStatus; dash: number; offset: number }> = []
  let offset = 0
  PIPELINE_ORDER.forEach((status) => {
    const value = p[status]
    if (total <= 0 || value <= 0) return
    const length = (value / total) * circumference
    segments.push({ status, dash: Math.max(0, length - gap), offset })
    offset += length
  })

  return (
    <section className={CARD} aria-labelledby="pregled-u-toku">
      <PanelTitle id="pregled-u-toku" eyebrow="Sada" title="Porudžbine u toku" />
      <div className="flex flex-col items-center gap-5 sm:flex-row">
        <div className="relative shrink-0" style={{ width: size, height: size }}>
          <svg
            width={size}
            height={size}
            viewBox={`0 0 ${size} ${size}`}
            role="img"
            aria-label={`U toku: ${ordersLabel(total)}`}
          >
            <circle cx={center} cy={center} r={radius} fill="none" stroke="rgb(251 248 241 / 0.08)" strokeWidth={stroke} />
            {segments.map((s) => (
              <motion.circle
                key={s.status}
                cx={center}
                cy={center}
                r={radius}
                fill="none"
                stroke={PIPELINE_COLORS[s.status]}
                strokeWidth={stroke}
                transform={`rotate(-90 ${center} ${center})`}
                strokeDasharray={`${s.dash} ${circumference - s.dash}`}
                initial={reduce ? false : { strokeDashoffset: circumference }}
                animate={{ strokeDashoffset: -s.offset }}
                transition={{ duration: reduce ? 0 : 1, ease: EASE_OUT }}
              />
            ))}
          </svg>
          <div aria-hidden="true" className="absolute inset-0 flex flex-col items-center justify-center">
            <span className="font-display text-3xl font-semibold tabular-nums text-cream-50">{formatNumber(total)}</span>
            <span className="text-xs text-cream-200/60">u toku</span>
          </div>
        </div>
        <ul className="w-full min-w-0 space-y-1">
          {PIPELINE_ORDER.map((status) => (
            <li key={status}>
              <Link
                href={`/admin/porudzbine?status=${status}`}
                className={`flex min-h-[44px] items-center gap-3 rounded-xl px-2 transition hover:bg-cream-100/[0.05] ${ADMIN.focus}`}
              >
                <span className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: PIPELINE_COLORS[status] }} aria-hidden="true" />
                <span className="min-w-0 flex-1 truncate text-sm text-cream-100/90">{statusLabel(status, 'kurir')}</span>
                <span className="text-sm font-semibold tabular-nums text-cream-50">{formatNumber(p[status])}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
      {total === 0 ? <p className="mt-4 text-center text-sm text-cream-200/55">Trenutno nema porudžbina u radu.</p> : null}
    </section>
  )
}

// ---------------------------------------------------------------- upozorenja

function alertCopy(alert: StatsAlert, now: number): { text: string; href: string } {
  switch (alert.kind) {
    case 'nova_waiting':
      return {
        text: `Čeka preuzimanje duže od 30 minuta: ${ordersLabel(alert.count)}${
          alert.since ? ` (najstarija stigla ${timeAgo(alert.since, now)})` : ''
        }`,
        href: '/admin/porudzbine?status=nova',
      }
    case 'packed_waiting':
      return {
        text: `Spakovano za kurira, a nije predato duže od 24 sata: ${ordersLabel(alert.count)}`,
        href: '/admin/porudzbine?status=spakovana&nacin=kurir',
      }
    case 'store_closed':
      return { text: 'Prodavnica je zatvorena — kupci ne mogu da poruče', href: '/admin/podesavanja' }
    case 'no_delivery_method':
      return { text: 'Isključeni su i dostava i preuzimanje u radnji', href: '/admin/podesavanja' }
    case 'seller_ids_missing':
    default:
      return { text: 'PIB i matični broj nisu upisani u podešavanjima', href: '/admin/podesavanja' }
  }
}

export function AlertsPanel({ alerts, now }: { alerts: StatsAlert[]; now: number }) {
  if (alerts.length === 0) return null
  return (
    <section aria-label="Upozorenja" className="space-y-2">
      {alerts.map((alert) => {
        const copy = alertCopy(alert, now)
        const urgent = alert.kind === 'nova_waiting' || alert.kind === 'store_closed' || alert.kind === 'no_delivery_method'
        return (
          <Link
            key={alert.kind}
            href={copy.href}
            className={`group flex min-h-[52px] items-center gap-3 rounded-2xl px-4 py-3 text-sm ring-1 ring-inset transition ${ADMIN.focus} ${
              urgent
                ? 'bg-rose-400/10 text-rose-100 ring-rose-400/30 hover:bg-rose-400/15'
                : 'bg-honey-400/10 text-honey-100 ring-honey-400/25 hover:bg-honey-400/15'
            }`}
          >
            <AlertTriangle className="h-5 w-5 shrink-0" aria-hidden="true" />
            <span className="min-w-0 flex-1 font-semibold">{copy.text}</span>
            <ArrowRight className="h-4 w-4 shrink-0 transition group-hover:translate-x-0.5" aria-hidden="true" />
          </Link>
        )
      })}
    </section>
  )
}

// ---------------------------------------------------------------- najprodavanije

function productLeading(p: TopProduct) {
  if (p.imageId) {
    return (
      <ProductImage
        imageId={p.imageId}
        name={p.name}
        tone={p.categoryTone}
        icon={p.categoryIcon}
        variant="t"
        compact
        className="h-10 w-10 shrink-0 rounded-xl"
      />
    )
  }
  const tone = adminTone(p.categoryTone)
  return (
    <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset ${tone.tile}`} aria-hidden="true">
      <CategoryIcon icon={p.categoryIcon} className="h-5 w-5" />
    </span>
  )
}

function unitsLabel(p: TopProduct): string {
  if (p.unit === 'kg') {
    return p.weightKg > 0 ? formatQty(p.weightKg, 'kg') : `${formatNumber(p.units)} stavki`
  }
  return `${formatNumber(p.units)} kom`
}

export function TopProductsPanel({ data }: { data: AdminStats }) {
  const [mode, setMode] = useState<'revenue' | 'quantity'>('revenue')
  const list = mode === 'revenue' ? data.topProducts.byRevenue : data.topProducts.byQuantity
  const items: BarListItem[] = list.slice(0, 8).map((p) => ({
    key: p.key,
    label: p.name,
    value: mode === 'revenue' ? p.revenue : p.units,
    valueLabel: mode === 'revenue' ? formatRsd(Math.round(p.revenue)) : unitsLabel(p),
    secondary: ordersLabel(p.orders),
    leading: productLeading(p),
    href: p.productId ? `/admin/proizvodi/${p.productId}` : null,
    linkTitle: p.productId ? `Otvori proizvod: ${p.name}` : undefined,
  }))
  return (
    <section className={CARD} aria-labelledby="pregled-top-proizvodi">
      <PanelTitle
        id="pregled-top-proizvodi"
        eyebrow={periodOption(data.period).label}
        title="Najprodavaniji proizvodi"
        action={
          <SegmentedControl
            size="sm"
            value={mode}
            onChange={setMode}
            ariaLabel="Rangiranje proizvoda"
            options={[
              { value: 'revenue', label: 'Promet' },
              { value: 'quantity', label: 'Količina' },
            ]}
          />
        }
      />
      {items.length > 0 ? (
        <BarList items={items} ariaLabel="Najprodavaniji proizvodi" />
      ) : (
        <EmptyNote>Lista se puni sa prvim porudžbinama.</EmptyNote>
      )}
    </section>
  )
}

export function TopCategoriesPanel({ data }: { data: AdminStats }) {
  const items: BarListItem[] = data.topCategories.slice(0, 6).map((c) => {
    const tone = adminTone(c.tone)
    return {
      key: c.categoryId === null ? 'bez' : String(c.categoryId),
      label: c.name,
      value: c.revenue,
      valueLabel: formatRsd(Math.round(c.revenue)),
      secondary: ordersLabel(c.orders),
      leading: (
        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset ${tone.tile}`} aria-hidden="true">
          <CategoryIcon icon={c.icon} className="h-4 w-4" />
        </span>
      ),
      href: c.categoryId === null ? '/admin/proizvodi?kategorija=bez' : `/admin/proizvodi?kategorija=${c.categoryId}`,
    }
  })
  return (
    <section className={CARD} aria-labelledby="pregled-kategorije">
      <PanelTitle id="pregled-kategorije" eyebrow="Po prometu" title="Kategorije" />
      {items.length > 0 ? <BarList items={items} ariaLabel="Kategorije po prometu" /> : <EmptyNote>Još nema prodaje.</EmptyNote>}
    </section>
  )
}

export function CitiesDeliveryPanel({ data }: { data: AdminStats }) {
  const cities: BarListItem[] = data.topCities.slice(0, 6).map((c) => ({
    key: c.city,
    label: c.city,
    value: c.orders,
    valueLabel: ordersLabel(c.orders),
    secondary: formatRsd(Math.round(c.revenue)),
    leading: (
      <span
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sky-400/15 text-sky-200 ring-1 ring-inset ring-sky-400/30"
        aria-hidden="true"
      >
        <MapPin className="h-4 w-4" />
      </span>
    ),
  }))
  const d = data.delivery
  return (
    <section className={CARD} aria-labelledby="pregled-isporuka">
      <PanelTitle id="pregled-isporuka" eyebrow="Isporuka" title="Kurir ili radnja" />
      {d.kurir.orders + d.preuzimanje.orders > 0 ? (
        <SplitBar
          ariaLabel="Porudžbine po načinu isporuke"
          valueLabel={ordersLabel}
          segments={[
            {
              key: 'kurir',
              label: 'Kurir',
              value: d.kurir.orders,
              color: DELIVERY_COLORS.kurir,
              detail: formatRsd(Math.round(d.kurir.revenue)),
              href: '/admin/porudzbine?status=sve&nacin=kurir',
            },
            {
              key: 'preuzimanje',
              label: 'Preuzimanje u radnji',
              value: d.preuzimanje.orders,
              color: DELIVERY_COLORS.preuzimanje,
              detail: formatRsd(Math.round(d.preuzimanje.revenue)),
              href: '/admin/porudzbine?status=sve&nacin=preuzimanje',
            },
          ]}
        />
      ) : (
        <div className="flex items-center gap-3 rounded-2xl bg-forest-950/40 px-4 py-4 text-sm text-cream-200/60">
          <Truck className="h-5 w-5 shrink-0 text-cream-200/40" aria-hidden="true" />
          <Store className="h-5 w-5 shrink-0 text-cream-200/40" aria-hidden="true" />
          Podela se pojavljuje sa prvim porudžbinama.
        </div>
      )}
      <h3 className="mb-3 mt-6 text-xs font-semibold uppercase tracking-wider text-cream-200/55">Gradovi (kurir)</h3>
      {cities.length > 0 ? (
        <BarList items={cities} ariaLabel="Gradovi po broju porudžbina" />
      ) : (
        <EmptyNote>Još nema pošiljki.</EmptyNote>
      )}
    </section>
  )
}

// ---------------------------------------------------------------- poslednje porudžbine

export function RecentOrdersPanel({ data, now }: { data: AdminStats; now: number }) {
  const reduce = useReducedMotion()
  return (
    <section className={CARD} aria-labelledby="pregled-poslednje">
      <PanelTitle
        id="pregled-poslednje"
        eyebrow="Najnovije"
        title="Poslednje porudžbine"
        action={
          <Link
            href="/admin/porudzbine?status=sve"
            className={`inline-flex min-h-[44px] items-center gap-1 rounded-xl px-2 text-sm font-semibold text-leaf-300 hover:text-leaf-200 ${ADMIN.focus}`}
          >
            Sve porudžbine
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        }
      />
      {data.recentOrders.length === 0 ? (
        <EmptyNote>Prva porudžbina će se pojaviti ovde čim stigne.</EmptyNote>
      ) : (
        <ul className="-mx-2 space-y-0.5">
          {data.recentOrders.slice(0, 8).map((o, i) => (
            <motion.li
              key={o.code}
              initial={reduce ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: reduce ? 0 : 0.35, delay: reduce ? 0 : i * 0.03, ease: EASE_OUT }}
            >
              <Link
                href={`/admin/porudzbine/${o.code}`}
                className={`flex min-h-[56px] items-center gap-3 rounded-2xl px-2 py-2 transition hover:bg-cream-100/[0.05] ${ADMIN.focus}`}
              >
                <span className="w-[5.5rem] shrink-0 font-display text-base font-semibold tabular-nums text-cream-50">
                  {orderCodeLabel(o.code)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-cream-100">{o.customer}</span>
                  <span className="flex items-center gap-1 truncate text-xs text-cream-200/55">
                    <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
                    {timeAgo(o.createdAt, now)} · {o.deliveryMethod === 'kurir' ? o.city || 'kurir' : 'u radnji'}
                  </span>
                </span>
                <StatusBadge status={o.status} method={o.deliveryMethod} theme="dark" size="sm" className="hidden sm:inline-flex" />
                <span className="shrink-0 text-right text-sm font-semibold tabular-nums text-cream-50">
                  {formatRsd(Math.round(o.total))}
                </span>
              </Link>
            </motion.li>
          ))}
        </ul>
      )}
    </section>
  )
}
