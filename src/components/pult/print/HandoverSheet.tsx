// Spisak paketa koje kurir potpisuje pri preuzimanju (A4). Za Poštu se umesto njega štampa prijemna knjiga.
import { formatDateTime, formatPhoneDisplay, formatRsd, formatWeight, orderCodeLabel } from '@/lib/shop/format'
import type { HandoverRow, HandoverView, ShippingSettings } from '@/lib/shop/shipping'
import { senderLines } from './PostLabels'

export function HandoverSheet({ handover, rows, sender }: { handover: HandoverView; rows: HandoverRow[]; sender: ShippingSettings }) {
  const from = senderLines(sender)
  return (
    <article className="mx-auto w-full min-w-[620px] max-w-[190mm] rounded-[24px] bg-white p-6 text-ink ring-1 ring-forest-900/[0.07] sm:p-10 print:min-w-0 print:max-w-none print:rounded-none print:p-0 print:ring-0">
      <header className="flex items-start justify-between gap-6 border-b-2 border-ink pb-3">
        <div className="text-sm leading-snug">
          <p className="text-lg font-extrabold">{from.name}</p>
          <p>
            {from.address}, {from.phone}
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-lg font-extrabold">Predaja kuriru br. {handover.id}</p>
          <p className="text-sm">
            {formatDateTime(handover.createdAt)}
            {handover.courierName ? `, ${handover.courierName}` : ''}
          </p>
        </div>
      </header>
      <table className="mt-4 w-full border-collapse text-left text-sm print:text-[10pt]">
        <thead>
          <tr className="border-b-2 border-ink text-ink/70">
            {['', 'Porudžbina', 'Primalac', 'Adresa', 'Broj pošiljke', 'Masa', 'Otkupnina'].map((head, index) => (
              <th scope="col" key={head || 'rb'} className={`py-1.5 pr-3 font-semibold ${index > 4 ? 'text-right' : ''}`}>
                {head}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={row.code} className="border-b border-ink/20 align-top" style={{ breakInside: 'avoid' }}>
              <td className="py-1.5 pr-3 tabular-nums">{index + 1}.</td>
              <td className="whitespace-nowrap py-1.5 pr-3 font-bold tabular-nums">{orderCodeLabel(row.code)}</td>
              <td className="py-1.5 pr-3">
                {row.name}
                <span className="block whitespace-nowrap tabular-nums text-ink/70">{formatPhoneDisplay(row.phone)}</span>
              </td>
              <td className="py-1.5 pr-3">
                {row.address}
                <span className="block">{[row.postalCode, row.city].filter(Boolean).join(' ')}</span>
              </td>
              <td className="py-1.5 pr-3 tabular-nums">{row.trackingNumber || '—'}</td>
              <td className="whitespace-nowrap py-1.5 pr-3 text-right tabular-nums">
                {formatWeight(row.weightG)}
                {row.parcels > 1 ? <span className="block">{row.parcels} paketa</span> : null}
              </td>
              <td className="whitespace-nowrap py-1.5 text-right font-semibold tabular-nums">{row.codAmount > 0 ? formatRsd(row.codAmount) : '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-4 text-right text-base font-extrabold tabular-nums">
        Ukupno {handover.parcels} kom, {formatRsd(handover.codTotal)}
      </p>
      <footer className="mt-12 flex justify-between gap-6 text-sm" style={{ breakInside: 'avoid' }}>
        <span>Predao/la: ____________________</span>
        <span>Kurir: ____________________</span>
        <span>Vreme: ______________</span>
      </footer>
    </article>
  )
}
