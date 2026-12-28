// Ono što radnica mora da zna pre nego što krene da pakuje. Prikazuje se samo kad postoji razlog.
import { AlertTriangle, XCircle } from 'lucide-react'
import Link from 'next/link'
import type { ReactNode } from 'react'
import { formatRsd, orderCodeLabel, plural } from '@/lib/shop/format'
import type { StaffOrderDetail } from '@/lib/shop/types'
import { pultOrderPath } from '../shared'

interface Alert {
  key: string
  tone: 'rose' | 'honey' | 'gray'
  text: ReactNode
}

const TONES = { rose: 'bg-rose-100 text-rose-900', honey: 'bg-honey-100 text-honey-900', gray: 'bg-stone-200/70 text-stone-800' }

export function OrderAlerts({ order }: { order: StaffOrderDetail }) {
  const alerts: Alert[] = []
  const beforeCourier = order.status === 'nova' || order.status === 'u_pripremi' || order.status === 'spakovana'
  if (order.status === 'otkazana') alerts.push({ key: 'otkaz', tone: 'gray', text: `Otkazana: ${order.cancelReason || 'bez razloga'}` })
  if (beforeCourier && order.possibleDuplicateOf) {
    alerts.push({
      key: 'dupla',
      tone: 'honey',
      text: (
        <>
          Isti kupac je malo pre poručio isto (
          <Link href={pultOrderPath(order.possibleDuplicateOf)} className="font-extrabold underline underline-offset-2">
            {orderCodeLabel(order.possibleDuplicateOf)}
          </Link>
          ). Pozovite ga pre pakovanja.
        </>
      ),
    })
  }
  if (beforeCourier && order.history.returned > 0) {
    const n = order.history.returned
    alerts.push({
      key: 'vraceno',
      tone: 'rose',
      text: `Kupac ranije nije preuzeo ${n} ${plural(n, 'paket', 'paketa', 'paketa')}. Pozovite ga pre slanja.`,
    })
  }
  if (beforeCourier && order.addressStatus === 'neispravna') {
    alerts.push({ key: 'adresa', tone: 'rose', text: `Pošta ne prepoznaje adresu. ${order.addressMessage || 'Proverite je sa kupcem.'}` })
  }
  if (beforeCourier && order.belowFreeDelivery !== null) {
    alerts.push({
      key: 'dostava',
      tone: 'honey',
      text: `Posle izmena iznos je ispod ${formatRsd(order.belowFreeDelivery)}, a dostava je računata kao besplatna.`,
    })
  }
  if (!alerts.length) return null
  return (
    <ul className="space-y-2">
      {alerts.map((alert) => (
        <li key={alert.key} className={`flex items-start gap-2.5 rounded-[18px] px-4 py-3 text-[15px] font-semibold leading-snug ${TONES[alert.tone]}`}>
          {alert.tone === 'gray' ? (
            <XCircle className="mt-px h-5 w-5 shrink-0" aria-hidden="true" />
          ) : (
            <AlertTriangle className="mt-px h-5 w-5 shrink-0" aria-hidden="true" />
          )}
          <span className="min-w-0">{alert.text}</span>
        </li>
      ))}
    </ul>
  )
}
