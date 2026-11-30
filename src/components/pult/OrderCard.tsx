'use client'

// Velika kartica porudžbine na tabli — sve što radnica treba da vidi jednim pogledom.
import { motion, useReducedMotion } from 'framer-motion'
import { Clock, MessageCircle, Package, Scale, Store, Truck, User } from 'lucide-react'
import Link from 'next/link'
import { StatusBadge } from '@/components/shop/ui/StatusBadge'
import { formatRsd, formatTime, itemsLabel, orderCodeLabel, timeAgo } from '@/lib/shop/format'
import { STATUS_META, TONE_LIGHT } from '@/lib/shop/order-status'
import type { StaffOrderListItem } from '@/lib/shop/types'
import { PULT_FOCUS, WAIT_PILL, customerName, pultOrderPath, waitTone } from './shared'

const EASE_OUT: [number, number, number, number] = [0.16, 1, 0.3, 1]

export function OrderCard({
  order,
  now,
  fresh = false,
}: {
  order: StaffOrderListItem
  /** vreme po satu servera; null do montiranja */
  now: number | null
  /** upravo stigla — kratko istaknuta */
  fresh?: boolean
}) {
  const reduce = useReducedMotion()
  const tone = TONE_LIGHT[STATUS_META[order.status].tone]
  const wait = waitTone(order.createdAt, order.status, now)
  const active = order.status === 'nova' || order.status === 'u_pripremi'
  const toPick = Math.max(0, order.itemCount - order.missingCount)
  const picked = Math.min(order.pickedCount, toPick)
  const pct = toPick > 0 ? Math.round((picked / toPick) * 100) : 0
  const age = now === null ? formatTime(order.createdAt) : timeAgo(order.createdAt, now)
  const kurir = order.deliveryMethod === 'kurir'

  return (
    <Link
      href={pultOrderPath(order.code)}
      data-testid="pult-order-card"
      data-code={order.code}
      className={`group relative block h-full overflow-hidden rounded-3xl bg-white p-5 pl-6 shadow-soft ring-1 ring-ink/[0.06] transition hover:shadow-lift active:scale-[0.985] ${PULT_FOCUS}`}
    >
      <span aria-hidden="true" className={`absolute inset-y-0 left-0 w-1.5 ${tone.dot}`} />
      {fresh ? (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-3xl ring-4 ring-inset ring-honey-300 motion-safe:animate-pulse-soft"
        />
      ) : null}

      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span className="font-display text-[28px] font-bold leading-none tracking-tight text-ink">
            {orderCodeLabel(order.code)}
          </span>
          {fresh ? (
            <span className="rounded-full bg-honey-400 px-2.5 py-0.5 text-xs font-bold uppercase tracking-wide text-forest-950">
              Novo
            </span>
          ) : null}
        </div>
        <StatusBadge status={order.status} method={order.deliveryMethod} pulse={reduce ? false : undefined} />
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-sm font-semibold ${WAIT_PILL[wait]}`}>
          <Clock className="h-4 w-4" aria-hidden="true" />
          {age}
        </span>
        <span className="inline-flex items-center gap-1.5 text-sm text-ink/70">
          {kurir ? <Truck className="h-4 w-4" aria-hidden="true" /> : <Store className="h-4 w-4" aria-hidden="true" />}
          {kurir ? order.city || 'Dostava kurirom' : 'Preuzimanje u radnji'}
        </span>
      </div>

      <p className="mt-3 truncate text-xl font-semibold leading-snug text-ink">{customerName(order)}</p>

      <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-ink/75">
        <span className="inline-flex items-center gap-1.5">
          <Package className="h-4 w-4" aria-hidden="true" />
          {itemsLabel(order.itemCount)}
        </span>
        {order.hasWeighted ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-leaf-50 px-2 py-0.5 text-xs font-semibold text-leaf-800 ring-1 ring-inset ring-leaf-200">
            <Scale className="h-3.5 w-3.5" aria-hidden="true" />
            Na meru (kg)
          </span>
        ) : null}
        {order.missingCount > 0 ? (
          <span className="rounded-full bg-rose-50 px-2 py-0.5 text-xs font-semibold text-rose-800 ring-1 ring-inset ring-rose-200">
            {order.missingCount} nema na stanju
          </span>
        ) : null}
      </div>

      {active && toPick > 0 ? (
        <div className="mt-4">
          <div className="flex items-center justify-between text-sm">
            <span className="font-semibold text-ink/80">
              Spakovano {picked} od {toPick}
            </span>
            <span className="tabular-nums text-ink/55">{pct}%</span>
          </div>
          <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-ink/[0.07]">
            <motion.div
              className={`h-full rounded-full ${picked === toPick ? 'bg-leaf-500' : 'bg-sky-500'}`}
              initial={false}
              animate={{ width: `${pct}%` }}
              transition={reduce ? { duration: 0 } : { duration: 0.5, ease: EASE_OUT }}
            />
          </div>
        </div>
      ) : null}

      {order.note ? (
        <p className="mt-4 flex items-start gap-2 rounded-2xl bg-honey-50 px-3 py-2 text-sm leading-snug text-honey-900 ring-1 ring-inset ring-honey-200">
          <MessageCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="line-clamp-2">{order.note}</span>
        </p>
      ) : null}

      <div className="mt-4 flex flex-wrap items-end justify-between gap-2 border-t border-ink/[0.06] pt-3">
        <span className="inline-flex min-w-0 items-center gap-1.5 text-sm text-ink/65">
          <User className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="truncate">{order.assignedToName || (active ? 'Niko nije preuzeo' : '—')}</span>
        </span>
        <span className="text-xl font-bold tabular-nums text-ink">{formatRsd(order.total)}</span>
      </div>
    </Link>
  )
}
