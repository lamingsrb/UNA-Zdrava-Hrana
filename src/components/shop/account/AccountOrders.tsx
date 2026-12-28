// Spisak porudžbina prijavljenog kupca. Linkovi su BEZ tokena: strana za praćenje sama prepoznaje
// vlasnika po sesiji, pa na deljenom računaru posle odjave ne ostaje kolačić koji otvara porudžbinu.
// Bez 'use client', crta se na serveru.
import Link from 'next/link'
import { ReorderButton } from '@/components/shop/checkout/OrderActions'
import { OrderStatusPill } from '@/components/shop/checkout/OrderStatusPill'
import { EmptyState } from '@/components/shop/storefront/EmptyState'
import { formatDate, formatRsd, itemsLabel, orderCodeLabel } from '@/lib/shop/format'
import type { CustomerOrderSummary } from '@/lib/shop/orders'
import { SHOP_BASE, orderTrackingPath } from '@/lib/shop/urls'

export function AccountOrders({ orders }: { orders: CustomerOrderSummary[] }) {
  return (
    <section aria-labelledby="account-orders-title" data-testid="account-orders" className="min-w-0">
      <h2 id="account-orders-title" className="sr-only">
        Moje porudžbine
      </h2>
      {orders.length === 0 ? (
        <EmptyState icon="bag" title="Još nemate porudžbina" message="Ovde stižu porudžbine poslate dok ste prijavljeni.">
          <Link href={SHOP_BASE} className="btn bg-leaf-700 text-white hover:bg-leaf-800 min-h-[48px]">
            Pogledajte ponudu
          </Link>
        </EmptyState>
      ) : (
        <ul className="grid gap-3">
          {orders.map((order) => (
            <li key={order.code} className="rounded-[24px] bg-white p-4 ring-1 ring-forest-900/[0.06] sm:p-5">
              <a href={orderTrackingPath(order.code)} data-order-code={order.code} className="group block rounded-2xl">
                <span className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
                  <span className="font-sans text-lg font-extrabold text-forest-900 group-hover:text-leaf-800">{orderCodeLabel(order.code)}</span>
                  <OrderStatusPill status={order.status} method={order.deliveryMethod} size="sm" />
                </span>
                <span className="mt-1 flex items-baseline justify-between gap-3 font-sans text-sm text-forest-900/65">
                  <span>
                    {formatDate(order.createdAt)}, {itemsLabel(order.itemCount)}
                  </span>
                  <span className="text-base font-extrabold tabular-nums text-forest-900">{formatRsd(order.total)}</span>
                </span>
                <span className="mt-1.5 line-clamp-1 font-sans text-sm text-forest-900/75">{order.itemNames.join(', ')}</span>
              </a>
              {order.lines.length ? <ReorderButton lines={order.lines} className="mt-3 w-full !bg-leaf-100 !text-leaf-900 hover:!bg-leaf-200 sm:w-auto" /> : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
