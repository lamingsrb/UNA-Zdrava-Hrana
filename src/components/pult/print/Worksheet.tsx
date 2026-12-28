// Radni list za pakovanje: krupne količine, šifre i nazivi sa kase, mesto za izmerenu težinu.
// Ostaje u radnji, ne ide u paket.
import { formatDateTime, formatPhoneDisplay, formatQty, formatRsd, orderCodeLabel } from '@/lib/shop/format'
import type { StaffOrderDetail } from '@/lib/shop/types'
import { SUBSTITUTION_WISH, customerName } from '../shared'

export function Worksheet({ order }: { order: StaffOrderDetail }) {
  const kurir = order.deliveryMethod === 'kurir'
  return (
    <article
      aria-label={`Radni list ${orderCodeLabel(order.code)}`}
      className="mx-auto w-full max-w-[190mm] rounded-[24px] bg-white p-4 text-ink ring-1 ring-forest-900/[0.07] sm:p-10 print:max-w-none print:rounded-none print:p-0 print:ring-0"
    >
      <header className="flex items-start justify-between gap-6 border-b-2 border-ink pb-3">
        <div>
          <p className="whitespace-nowrap text-2xl font-extrabold tabular-nums tracking-tight sm:text-3xl print:text-3xl">{orderCodeLabel(order.code)}</p>
          <p className="text-sm text-ink/70">Radni list, {formatDateTime(order.createdAt)}</p>
        </div>
        <div className="text-right text-[15px] leading-snug">
          <p className="text-lg font-extrabold">{customerName(order)}</p>
          <p className="font-semibold tabular-nums">{formatPhoneDisplay(order.phone)}</p>
          <p>{kurir ? [order.address, order.postalCode, order.city].filter(Boolean).join(', ') : 'Preuzima u radnji'}</p>
        </div>
      </header>

      {order.note ? (
        <p className="mt-3 border-2 border-ink px-3 py-2 text-base font-semibold leading-snug">Kupac napominje: {order.note}</p>
      ) : null}
      <p className="mt-2 text-sm font-semibold">{SUBSTITUTION_WISH[order.substitution]}</p>

      <table className="mt-3 w-full border-collapse text-left text-[15px] print:text-[11.5pt]">
        <thead>
          <tr className="border-b-2 border-ink text-sm text-ink/70">
            <th scope="col" className="w-8 py-1.5 pr-2">
              <span className="sr-only">Spakovano</span>
            </th>
            <th scope="col" className="py-1.5 pr-3 text-right font-semibold">
              Količina
            </th>
            <th scope="col" className="py-1.5 pr-3 font-semibold">
              Artikal
            </th>
            <th scope="col" className="py-1.5 pr-3 font-semibold">
              Šifra
            </th>
            <th scope="col" className="py-1.5 text-right font-semibold">
              Izmereno
            </th>
          </tr>
        </thead>
        <tbody>
          {order.items.map((item) => {
            const missing = item.status === 'nedostaje'
            return (
              <tr key={item.id} className="border-b border-ink/20 align-top" style={{ breakInside: 'avoid' }}>
                <td className="py-2 pr-2">
                  <span aria-hidden="true" className="mt-0.5 flex h-5 w-5 items-center justify-center border-2 border-ink text-xs font-bold">
                    {item.picked && !missing ? '✓' : ''}
                  </span>
                </td>
                <td className="whitespace-nowrap py-2 pr-3 text-right text-xl font-extrabold leading-tight tabular-nums">
                  {missing ? '0' : formatQty(item.quantity, item.unit, { grams: true })}
                </td>
                <td className={`py-2 pr-3 ${missing ? 'text-ink/50 line-through' : ''}`}>
                  <span className="font-bold">{item.name}</span>
                  {item.posName && item.posName !== item.name ? <span className="block text-sm text-ink/70">na kasi: {item.posName}</span> : null}
                </td>
                <td className="whitespace-nowrap py-2 pr-3 font-semibold tabular-nums">
                  {item.sku}
                  {item.barcode ? <span className="block text-xs font-normal text-ink/60">{item.barcode}</span> : null}
                </td>
                <td className="whitespace-nowrap py-2 text-right tabular-nums">
                  {item.unit === 'kg' && !missing ? (item.packedQuantity !== null ? formatQty(item.packedQuantity, 'kg') : '________ kg') : ''}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>

      <div className="mt-4 flex items-baseline justify-between gap-4 text-[15px]" style={{ breakInside: 'avoid' }}>
        <span>
          Broj računa: ______________<span className="max-sm:hidden print:inline">______</span>
        </span>
        <span className="whitespace-nowrap text-lg font-extrabold tabular-nums">{formatRsd(order.total)}</span>
      </div>
      {order.internalNote ? <p className="mt-3 text-sm">Interna napomena: {order.internalNote}</p> : null}
    </article>
  )
}
