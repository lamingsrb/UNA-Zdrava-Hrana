'use client'

// Porudžbina na tabli: broj, koliko čeka, ko je i odakle, iznos i dokle se stiglo.
import { useReducedMotion } from 'framer-motion'
import { MessageCircle, Phone, Scale, Store, Truck } from 'lucide-react'
import Link from 'next/link'
import { StatusBadge } from '@/components/shop/ui/StatusBadge'
import { formatRsd, formatTime, formatWeight, itemsLabel, orderCodeLabel, plural, timeAgo } from '@/lib/shop/format'
import type { StaffOrderListItem } from '@/lib/shop/types'
import { PULT_FOCUS, WAIT_PILL, customerName, pultOrderPath, waitTone } from './shared'

/** Jedan red o paketu ili pakovanju, zavisno od koraka. */
export function orderStage(order: StaffOrderListItem): { text: string; warn: boolean } | null {
  const parcel = order.shipment
  if (order.status === 'spakovana') {
    if (order.deliveryMethod === 'preuzimanje') return { text: 'Čeka kupca u radnji', warn: false }
    if (parcel && (parcel.state === 'failed' || parcel.state === 'review')) return { text: 'Pošta nije primila paket', warn: true }
    if (parcel && parcel.state === 'saved') return { text: `Paket ${formatWeight(parcel.weightG)}, čeka kurira`, warn: false }
    if (parcel) return { text: 'Prijava kod Pošte je u toku', warn: false }
    return { text: 'Čeka kurira', warn: false }
  }
  if (order.status === 'poslata') {
    if (parcel && parcel.returned) return { text: 'Paket se vraća', warn: true }
    if (parcel && parcel.lastEventText) return { text: parcel.lastEventText, warn: false }
    if (parcel && parcel.trackingNumber) return { text: `Broj pošiljke ${parcel.trackingNumber}`, warn: false }
    return { text: 'Nema broja pošiljke', warn: true }
  }
  return null
}

export function OrderCard({
  order,
  now,
  fresh = false,
  showStatus = false,
}: {
  order: StaffOrderListItem
  /** vreme po satu servera; null do montiranja */
  now: number | null
  /** upravo stigla, kratko istaknuta */
  fresh?: boolean
  /** kartica „Sve": status nije jasan iz same kartice */
  showStatus?: boolean
}) {
  const reduce = useReducedMotion()
  const wait = waitTone(order.createdAt, order.status, now)
  const since = order.status === 'poslata' && order.shippedAt ? order.shippedAt : order.createdAt
  const age = now === null ? formatTime(since) : timeAgo(since, now)
  const kurir = order.deliveryMethod === 'kurir'
  const toPick = Math.max(0, order.itemCount)
  const picked = Math.min(order.pickedCount, toPick)
  const line = orderStage(order)

  return (
    <Link
      href={pultOrderPath(order.code)}
      data-testid="pult-order-card"
      data-code={order.code}
      className={`group relative flex h-full flex-col rounded-[22px] bg-white p-4 ring-1 transition active:scale-[0.985] ${PULT_FOCUS} ${
        fresh ? 'ring-2 ring-honey-400' : 'ring-forest-900/[0.07] hover:ring-forest-900/20'
      }`}
    >
      <div className="flex items-center gap-2">
        <span className="text-[17px] font-extrabold tabular-nums tracking-tight text-forest-900">{orderCodeLabel(order.code)}</span>
        {fresh ? <span className="rounded-full bg-honey-400 px-2 py-0.5 text-[11.5px] font-extrabold text-forest-950">Novo</span> : null}
        {order.source === 'telefon' ? (
          <span title="Upisana telefonom" className="flex h-6 w-6 items-center justify-center rounded-full bg-sky-100 text-sky-800">
            <Phone className="h-3.5 w-3.5" aria-label="Upisana telefonom" />
          </span>
        ) : null}
        {showStatus ? <StatusBadge status={order.status} method={order.deliveryMethod} size="sm" /> : null}
        <span className={`ml-auto shrink-0 rounded-full px-2.5 py-1 text-[13px] font-bold tabular-nums ${WAIT_PILL[wait]}`}>{age}</span>
      </div>

      <div className="mt-2 flex items-end justify-between gap-3">
        <p className="min-w-0 truncate text-lg font-bold leading-snug text-forest-900">{customerName(order)}</p>
        <span className="shrink-0 text-lg font-extrabold leading-snug tabular-nums text-forest-900">{formatRsd(order.total)}</span>
      </div>

      <p className="mt-0.5 flex items-center gap-1.5 text-sm font-medium text-forest-900/65">
        {kurir ? <Truck className="h-4 w-4 shrink-0" aria-hidden="true" /> : <Store className="h-4 w-4 shrink-0" aria-hidden="true" />}
        <span className="truncate">{kurir ? order.city || 'Kurirom' : 'Preuzima u radnji'}</span>
        <span aria-hidden="true">·</span>
        <span className="shrink-0">{itemsLabel(order.itemCount)}</span>
        {order.hasWeighted ? <Scale className="h-4 w-4 shrink-0 text-leaf-700" aria-label="Ima robe na meru" /> : null}
      </p>

      {order.note ? (
        <p className="mt-2 flex items-center gap-1.5 text-sm font-semibold text-honey-800">
          <MessageCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="truncate">{order.note}</span>
        </p>
      ) : null}

      {order.missingCount > 0 ? (
        <p className="mt-2 text-sm font-semibold text-rose-700">
          {order.missingCount} {plural(order.missingCount, 'artikal nije', 'artikla nisu', 'artikala nije')} na stanju
        </p>
      ) : null}

      {line ? <p className={`mt-2 truncate text-sm font-semibold ${line.warn ? 'text-rose-700' : 'text-forest-900/70'}`}>{line.text}</p> : null}

      {order.status === 'u_pripremi' ? (
        <div className="mt-auto flex items-center gap-3 pt-3">
          <div className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-forest-900/[0.08]">
            <div
              className="h-full rounded-full bg-leaf-600 transition-[width] duration-500"
              style={{ width: `${toPick ? Math.round((picked / toPick) * 100) : 0}%` }}
            />
          </div>
          <span className="shrink-0 text-[13px] font-bold tabular-nums text-forest-900/65">
            {picked} od {toPick}
            {order.assignedToName ? ` · ${order.assignedToName}` : ''}
          </span>
        </div>
      ) : null}
    </Link>
  )
}
