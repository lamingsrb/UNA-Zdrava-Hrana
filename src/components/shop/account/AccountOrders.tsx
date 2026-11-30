// Spisak porudžbina prijavljenog kupca. Linkovi su BEZ tokena: stranica praćenja sama prepoznaje
// vlasnika po sesiji, pa na deljenom računaru posle odjave ne ostaje kolačić koji otvara porudžbinu.
// Bez 'use client' — renderuje se na serveru.
import Link from 'next/link'
import { ArrowRight, ChevronRight, ShoppingBag, Store, Truck } from 'lucide-react'
import { OrderStatusPill } from '@/components/shop/checkout/OrderStatusPill'
import { isOrderOpen } from '@/components/shop/checkout/checkout-helpers'
import { deliveryMethodLabel, formatDate, formatRsd, itemsLabel, orderCodeLabel, plural } from '@/lib/shop/format'
import type { CustomerOrderSummary } from '@/lib/shop/orders'
import { SHOP_BASE, orderTrackingPath } from '@/lib/shop/urls'

export function AccountOrders({ orders }: { orders: CustomerOrderSummary[] }) {
  const activeCount = orders.filter((order) => isOrderOpen(order.status)).length

  return (
    <section
      aria-labelledby="account-orders-title"
      data-testid="account-orders"
      className="min-w-0 rounded-3xl border border-cream-200 bg-paper p-5 shadow-soft sm:p-7"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="account-orders-title" className="font-display text-xl font-semibold text-forest-900 sm:text-2xl">
          Moje porudžbine
        </h2>
        {orders.length > 0 ? (
          <p className="font-sans text-sm text-ink/55">
            {orders.length} {plural(orders.length, 'porudžbina', 'porudžbine', 'porudžbina')}
            {activeCount > 0 ? ` · ${activeCount} u toku` : ''}
          </p>
        ) : null}
      </div>

      {orders.length === 0 ? (
        <div className="mt-5 flex flex-col items-center rounded-2xl border border-dashed border-cream-300 bg-cream-50/60 px-6 py-10 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-leaf-50 text-leaf-700 ring-1 ring-leaf-100">
            <ShoppingBag className="h-6 w-6" aria-hidden="true" />
          </span>
          <p className="mt-4 font-display text-lg font-semibold text-forest-900">Još nemate porudžbina</p>
          <p className="mt-1 max-w-sm font-sans text-sm leading-relaxed text-ink/65">
            Ovde se prikazuju porudžbine poslate dok ste prijavljeni na nalog.
          </p>
          <Link href={SHOP_BASE} className="btn-primary mt-6 min-h-[44px]">
            Pogledajte ponudu
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      ) : (
        <ul className="mt-5 space-y-3">
          {orders.map((order) => {
            const kurir = order.deliveryMethod === 'kurir'
            return (
              <li key={order.code}>
                <a
                  href={orderTrackingPath(order.code)}
                  data-order-code={order.code}
                  className="group flex items-center gap-3 rounded-2xl border border-cream-200 bg-white p-4 transition duration-300 hover:-translate-y-0.5 hover:border-leaf-300 hover:shadow-soft focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-leaf-500/30 motion-reduce:transition-none motion-reduce:hover:translate-y-0 sm:gap-4 sm:p-5"
                >
                  <span className="hidden h-11 w-11 flex-none items-center justify-center rounded-xl bg-leaf-50 text-leaf-700 ring-1 ring-leaf-100 sm:flex">
                    {kurir ? <Truck className="h-5 w-5" aria-hidden="true" /> : <Store className="h-5 w-5" aria-hidden="true" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                      <span className="font-display text-lg font-semibold text-forest-900">
                        {orderCodeLabel(order.code)}
                      </span>
                      <OrderStatusPill status={order.status} method={order.deliveryMethod} size="sm" />
                    </span>
                    <span className="mt-1 block font-sans text-sm text-ink/60">
                      {formatDate(order.createdAt)} · {deliveryMethodLabel(order.deliveryMethod)} ·{' '}
                      {itemsLabel(order.itemCount)}
                      {/* na telefonu iznos ide u ovaj red, da široka oznaka statusa ne prelazi preko njega */}
                      <span className="font-semibold text-forest-900 sm:hidden"> · {formatRsd(order.total)}</span>
                    </span>
                  </span>
                  <span className="flex flex-none items-center gap-1.5 sm:gap-2">
                    <span className="hidden text-right font-sans text-sm font-bold text-forest-900 sm:inline sm:text-base">
                      {formatRsd(order.total)}
                    </span>
                    <ChevronRight
                      className="h-5 w-5 text-ink/30 transition group-hover:translate-x-0.5 group-hover:text-leaf-700"
                      aria-hidden="true"
                    />
                  </span>
                </a>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
