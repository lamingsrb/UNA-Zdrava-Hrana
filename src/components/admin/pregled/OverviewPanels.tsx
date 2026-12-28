'use client'

// Paneli Pregleda: najprodavaniji proizvodi, kategorije, gradovi i način isporuke, poslednje porudžbine.
import { ArrowRight } from 'lucide-react'
import Link from 'next/link'
import { useState, type ReactNode } from 'react'
import { ADMIN, SegmentedControl } from '@/components/admin/ui'
import { CategoryIcon } from '@/components/shop/ui/CategoryIcon'
import { ProductImage } from '@/components/shop/ui/ProductImage'
import { StatusBadge } from '@/components/shop/ui/StatusBadge'
import { toneClasses } from '@/components/shop/ui/tones'
import type { AdminStats, TopProduct } from '@/lib/shop/admin/stats'
import { formatNumber, formatQty, formatRsd, orderCodeLabel, timeAgo } from '@/lib/shop/format'
import { DELIVERY_COLORS, ordersLabel } from './format'
import { BarList, SplitBar, type BarListItem } from './primitives'

const CARD = `relative min-w-0 overflow-hidden ${ADMIN.card} p-5 sm:p-6`

/** inTab: na telefonu naslov već piše na izabranoj kartici, pa se ovde ne ponavlja */
function PanelTitle({ id, title, action, inTab = false }: { id: string; title: string; action?: ReactNode; inTab?: boolean }) {
  return (
    <div className={`flex flex-wrap items-center justify-between gap-2 sm:mb-3 sm:min-h-[36px] ${inTab && !action ? '' : 'mb-3'} ${inTab ? '' : 'min-h-[36px]'}`}>
      <h2 id={id} className={`text-lg font-extrabold tracking-tight text-forest-900 ${inTab ? 'max-sm:sr-only' : ''}`}>
        {title}
      </h2>
      {action}
    </div>
  )
}

function EmptyNote({ children }: { children: ReactNode }) {
  return <p className="rounded-2xl bg-forest-900/[0.035] px-4 py-6 text-center text-sm text-forest-900/60">{children}</p>
}

// ---------------------------------------------------------------- najprodavanije

function productLeading(p: TopProduct) {
  return (
    <ProductImage
      imageId={p.imageId}
      name={p.name}
      tone={p.categoryTone}
      icon={p.categoryIcon}
      unit={p.unit}
      variant="t"
      compact
      className="h-11 w-11 shrink-0 rounded-xl"
    />
  )
}

function unitsLabel(p: TopProduct): string {
  if (p.unit === 'kg') {
    return p.weightKg > 0 ? formatQty(p.weightKg, 'kg') : `${formatNumber(p.units)} stavki`
  }
  return `${formatNumber(p.units)} kom`
}

export function TopProductsPanel({ data, className = '' }: { data: AdminStats; className?: string }) {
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
    <section className={`${CARD} ${className}`} aria-labelledby="pregled-top-proizvodi">
      <PanelTitle
        id="pregled-top-proizvodi"
        title="Najprodavaniji proizvodi"
        inTab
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
        <BarList items={items} ariaLabel="Najprodavaniji proizvodi" phoneRows={5} />
      ) : (
        <EmptyNote>Lista se puni sa prvim porudžbinama.</EmptyNote>
      )}
    </section>
  )
}

export function TopCategoriesPanel({ data, className = '' }: { data: AdminStats; className?: string }) {
  const items: BarListItem[] = data.topCategories.slice(0, 6).map((c) => ({
    key: c.categoryId === null ? 'bez' : String(c.categoryId),
    label: c.name,
    value: c.revenue,
    valueLabel: formatRsd(Math.round(c.revenue)),
    secondary: ordersLabel(c.orders),
    leading: (
      <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${toneClasses(c.tone).tile} ${toneClasses(c.tone).text}`} aria-hidden="true">
        <CategoryIcon icon={c.icon} className="h-5 w-5" />
      </span>
    ),
    href: c.categoryId === null ? '/admin/proizvodi?kategorija=bez' : `/admin/proizvodi?kategorija=${c.categoryId}`,
  }))
  return (
    <section className={`${CARD} ${className}`} aria-labelledby="pregled-kategorije">
      <PanelTitle id="pregled-kategorije" title="Kategorije" inTab />
      {items.length > 0 ? <BarList items={items} ariaLabel="Kategorije po prometu" /> : <EmptyNote>Još nema prodaje.</EmptyNote>}
    </section>
  )
}

export function CitiesDeliveryPanel({ data, className = '' }: { data: AdminStats; className?: string }) {
  const cities: BarListItem[] = data.topCities.slice(0, 4).map((c) => ({
    key: c.city,
    label: c.city,
    value: c.orders,
    valueLabel: ordersLabel(c.orders),
    secondary: formatRsd(Math.round(c.revenue)),
  }))
  const d = data.delivery
  return (
    <section className={`${CARD} ${className}`} aria-labelledby="pregled-isporuka">
      <PanelTitle id="pregled-isporuka" title="Kurir ili radnja" inTab />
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
        <EmptyNote>Podela se pojavljuje sa prvim porudžbinama.</EmptyNote>
      )}
      {cities.length > 0 ? (
        <>
          <h3 className="mb-1 mt-5 text-[15px] font-bold text-forest-900">Gradovi kurirom</h3>
          <BarList items={cities} ariaLabel="Gradovi po broju porudžbina" />
        </>
      ) : null}
    </section>
  )
}

// ---------------------------------------------------------------- poslednje porudžbine

export function RecentOrdersPanel({ data, now, className = '' }: { data: AdminStats; now: number; className?: string }) {
  return (
    <section className={`${CARD} ${className}`} aria-labelledby="pregled-poslednje">
      <PanelTitle
        id="pregled-poslednje"
        title="Poslednje porudžbine"
        action={
          <Link
            href="/admin/porudzbine?status=sve"
            className={`inline-flex min-h-[44px] items-center gap-1 rounded-xl px-2 text-sm font-bold text-leaf-700 hover:text-leaf-800 ${ADMIN.focus}`}
          >
            Sve
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        }
      />
      {data.recentOrders.length === 0 ? (
        <EmptyNote>Prva porudžbina će se pojaviti ovde čim stigne.</EmptyNote>
      ) : (
        <ul className="-mx-2">
          {data.recentOrders.slice(0, 6).map((o, index) => (
            <li key={o.code} className={index >= 3 ? 'max-sm:hidden' : ''}>
              <Link
                href={`/admin/porudzbine/${o.code}`}
                className={`flex min-h-[56px] items-center gap-3 rounded-2xl px-2 py-1.5 transition hover:bg-forest-900/[0.03] ${ADMIN.focus}`}
              >
                <span className="min-w-0 flex-1 leading-snug">
                  <span className="block truncate text-[15px] font-bold text-forest-900">
                    <span className="tabular-nums">{orderCodeLabel(o.code)}</span> {o.customer}
                  </span>
                  <span className="block truncate text-[13px] text-forest-900/60">
                    {timeAgo(o.createdAt, now)}, {o.deliveryMethod === 'kurir' ? o.city || 'kurirom' : 'preuzima u radnji'}
                  </span>
                </span>
                <span className="flex shrink-0 flex-col items-end gap-1">
                  <span className="text-[15px] font-extrabold tabular-nums text-forest-900">{formatRsd(Math.round(o.total))}</span>
                  <StatusBadge status={o.status} method={o.deliveryMethod} size="sm" />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
