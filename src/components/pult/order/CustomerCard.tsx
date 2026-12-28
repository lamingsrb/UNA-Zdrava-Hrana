'use client'

// Kupac: ime, poziv jednim dodirom, adresa i šta je napisao.
import { MapPin, MessageCircle, Pencil, Phone, Store } from 'lucide-react'
import { formatPhoneDisplay, plural } from '@/lib/shop/format'
import type { StaffOrderDetail } from '@/lib/shop/types'
import { PULT_CARD, PULT_FOCUS, customerName, pultButton } from '../shared'

export function CustomerCard({ order, onEdit }: { order: StaffOrderDetail; onEdit: (() => void) | null }) {
  const kurir = order.deliveryMethod === 'kurir'
  const before = order.history.delivered
  return (
    <section aria-label="Kupac" className={`${PULT_CARD} p-4`}>
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-xl font-extrabold leading-tight text-forest-900">{customerName(order)}</p>
          <p className={`mt-0.5 text-sm font-semibold ${before > 0 ? 'text-leaf-700' : 'text-forest-900/55'}`}>
            {before > 0 ? `Stalni kupac, ${before} ${plural(before, 'ranija porudžbina', 'ranije porudžbine', 'ranijih porudžbina')}` : 'Prva porudžbina'}
          </p>
        </div>
        {onEdit ? (
          <button
            type="button"
            onClick={onEdit}
            className={`-mr-1 -mt-1 inline-flex h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-bold text-forest-900/65 transition hover:bg-forest-900/5 hover:text-forest-900 ${PULT_FOCUS}`}
          >
            <Pencil className="h-4 w-4" aria-hidden="true" />
            Izmeni
          </button>
        ) : null}
      </div>

      {order.anonymized ? (
        <p className="mt-3 text-sm font-semibold text-forest-900/60">Lični podaci su obrisani.</p>
      ) : (
        <div className="mt-3 flex flex-wrap gap-2">
          <a href={`tel:${order.phone}`} className={pultButton('soft', 'min-w-0 flex-1 whitespace-nowrap tabular-nums')}>
            <Phone className="h-5 w-5 shrink-0" aria-hidden="true" />
            {formatPhoneDisplay(order.phone)}
          </a>
          {order.phone2 ? (
            <a href={`tel:${order.phone2}`} className={pultButton('secondary', 'min-w-0 flex-1 whitespace-nowrap tabular-nums')}>
              {formatPhoneDisplay(order.phone2)}
            </a>
          ) : null}
        </div>
      )}

      <p className="mt-3 flex items-start gap-2.5 text-[15px] font-semibold leading-snug text-forest-900">
        {kurir ? (
          <MapPin className="mt-px h-5 w-5 shrink-0 text-forest-900/45" aria-hidden="true" />
        ) : (
          <Store className="mt-px h-5 w-5 shrink-0 text-forest-900/45" aria-hidden="true" />
        )}
        {kurir ? (
          <span className="min-w-0">
            {order.address || 'Adresa nije upisana'}
            <span className="block text-forest-900/70">{[order.postalCode, order.city].filter(Boolean).join(' ')}</span>
          </span>
        ) : (
          <span>Preuzima u radnji</span>
        )}
      </p>
      {order.email ? <p className="mt-1.5 break-all pl-[30px] text-sm text-forest-900/60">{order.email}</p> : null}

      {order.note ? (
        <p className="mt-3 flex items-start gap-2.5 rounded-2xl bg-honey-100 px-3.5 py-3 text-[15px] font-semibold leading-snug text-honey-900">
          <MessageCircle className="mt-px h-5 w-5 shrink-0" aria-hidden="true" />
          <span className="min-w-0">
            <span className="sr-only">Napomena kupca: </span>
            {order.note}
          </span>
        </p>
      ) : null}
    </section>
  )
}
