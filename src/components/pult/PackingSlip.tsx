// Otpremnica za štampu (A4/A5): broj porudžbine, kupac, stavke sa poljima za štikliranje i šifrom
// sa kase, iznos za naplatu. Serverska komponenta — bez interne napomene (papir ide u paket).
import { formatDateTime, formatPhoneDisplay, formatQty, formatRsd, orderCodeLabel } from '@/lib/shop/format'
import { statusLabel } from '@/lib/shop/order-status'
import type { PublicSettings, StaffOrderDetail } from '@/lib/shop/types'
import { site } from '@/lib/site'
import { customerName } from './shared'

export function PackingSlip({ order, settings }: { order: StaffOrderDetail; settings: PublicSettings | null }) {
  const kurir = order.deliveryMethod === 'kurir'
  const sellerName = (settings && settings.sellerName) || site.name
  const sellerAddress =
    (settings && settings.sellerAddress) ||
    `${site.address.street}, ${site.address.postalCode} ${site.address.city} (${site.address.landmarkInline})`
  const sellerPhone = formatPhoneDisplay((settings && settings.sellerPhone) || site.phones.landline.e164)

  return (
    <article
      aria-label={`Otpremnica ${orderCodeLabel(order.code)}`}
      className="mx-auto w-full max-w-[210mm] rounded-3xl bg-white p-6 text-ink shadow-soft ring-1 ring-ink/[0.06] sm:p-10 print:max-w-none print:rounded-none print:p-0 print:shadow-none print:ring-0"
    >
      <header className="flex flex-wrap items-start justify-between gap-4 border-b-2 border-ink pb-4">
        <div>
          <p className="font-display text-2xl font-bold tracking-tight">UNA Zdrava Hrana</p>
          <p className="mt-1 text-sm leading-snug text-ink/70">
            {sellerName !== site.name ? (
              <>
                {sellerName}
                <br />
              </>
            ) : null}
            {sellerAddress}
            <br />
            Tel. {sellerPhone} · unazdravahrana.com
          </p>
        </div>
        <div className="text-right">
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-ink/60">Otpremnica</p>
          <p className="font-display text-[34px] font-bold leading-none tracking-tight">{orderCodeLabel(order.code)}</p>
          <p className="mt-1 text-sm text-ink/70">{formatDateTime(order.createdAt)}</p>
        </div>
      </header>

      <section className="mt-5 grid gap-4 sm:grid-cols-2 print:grid-cols-2">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-ink/55">Kupac</p>
          <p className="mt-1 text-lg font-bold leading-snug">{customerName(order)}</p>
          <p className="text-base">{formatPhoneDisplay(order.phone)}</p>
          {kurir ? (
            <p className="mt-1 text-base leading-snug">
              {order.address || '—'}
              <br />
              {[order.postalCode, order.city].filter(Boolean).join(' ')}
            </p>
          ) : null}
        </div>
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-ink/55">Isporuka</p>
          <p className="mt-1 text-lg font-bold leading-snug">{kurir ? 'Dostava kurirom' : 'Preuzimanje u radnji'}</p>
          <p className="text-base">{kurir ? 'Plaćanje pouzećem' : 'Plaćanje u radnji'}</p>
          {kurir && (order.courierName || order.trackingNumber) ? (
            <p className="mt-1 text-sm text-ink/70">
              {order.courierName || 'Kurir'}
              {order.trackingNumber ? ` · br. ${order.trackingNumber}` : ''}
            </p>
          ) : null}
          <p className="mt-1 text-sm text-ink/60">Status: {statusLabel(order.status, order.deliveryMethod)}</p>
        </div>
      </section>

      {order.note ? (
        <p className="mt-4 rounded-xl border-2 border-ink/80 px-4 py-2.5 text-base leading-snug">
          <span className="font-bold">Napomena kupca:</span> {order.note}
        </p>
      ) : null}

      <table className="mt-6 w-full border-collapse text-left text-sm sm:text-base print:text-[11pt]">
        <thead>
          <tr className="border-b-2 border-ink text-xs uppercase tracking-wider text-ink/70">
            <th scope="col" className="w-8 py-2 pr-2">
              <span className="sr-only">Spakovano</span>
            </th>
            <th scope="col" className="py-2 pr-2">
              Artikal
            </th>
            <th scope="col" className="py-2 pr-2">
              Šifra
            </th>
            <th scope="col" className="py-2 pr-2 text-right">
              Količina
            </th>
            <th scope="col" className="hidden py-2 pr-2 text-right sm:table-cell print:table-cell">
              Cena
            </th>
            <th scope="col" className="py-2 text-right">
              Iznos
            </th>
          </tr>
        </thead>
        <tbody>
          {order.items.map((item) => {
            const missing = item.status === 'nedostaje'
            const qty = item.packedQuantity !== null ? item.packedQuantity : item.quantity
            return (
              <tr key={item.id} className="border-b border-ink/15 align-top" style={{ breakInside: 'avoid' }}>
                <td className="py-2.5 pr-2">
                  <span
                    aria-hidden="true"
                    className={`mt-0.5 flex h-5 w-5 items-center justify-center border-2 border-ink/70 text-xs font-bold ${
                      item.picked && !missing ? 'bg-ink text-white' : ''
                    }`}
                  >
                    {item.picked && !missing ? '✓' : ''}
                  </span>
                </td>
                <td className={`py-2.5 pr-2 ${missing ? 'text-ink/45 line-through' : ''}`}>
                  <span className="font-semibold">{item.name}</span>
                  {item.posName && item.posName !== item.name ? (
                    <span className="block text-xs text-ink/60">Na kasi: {item.posName}</span>
                  ) : null}
                  {missing ? <span className="block text-xs font-bold no-underline">NEMA NA STANJU</span> : null}
                </td>
                <td className="py-2.5 pr-2 font-mono text-sm tabular-nums">{item.sku}</td>
                <td className="py-2.5 pr-2 text-right font-semibold tabular-nums">
                  {formatQty(qty, item.unit, { grams: true })}
                  {item.unit === 'kg' && item.packedQuantity !== null ? (
                    <span className="block text-xs font-normal text-ink/60">izmereno</span>
                  ) : null}
                </td>
                <td className="hidden py-2.5 pr-2 text-right tabular-nums sm:table-cell print:table-cell">
                  {formatRsd(item.unitPrice)}
                  {item.unit === 'kg' ? '/kg' : ''}
                </td>
                <td className={`py-2.5 text-right font-semibold tabular-nums ${missing ? 'text-ink/45' : ''}`}>
                  {missing ? '—' : formatRsd(item.lineTotal)}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>

      <section className="ml-auto mt-5 w-full max-w-sm space-y-1.5 text-base">
        <div className="flex justify-between">
          <span>Artikli</span>
          <span className="tabular-nums">{formatRsd(order.subtotal)}</span>
        </div>
        {kurir ? (
          <div className="flex justify-between">
            <span>Dostava</span>
            <span className="tabular-nums">
              {order.deliveryFee === null
                ? 'po cenovniku kurira'
                : order.deliveryFee === 0
                  ? 'besplatna'
                  : formatRsd(order.deliveryFee)}
            </span>
          </div>
        ) : null}
        <div className="flex items-baseline justify-between border-t-2 border-ink pt-2">
          <span className="text-lg font-bold">{kurir ? 'Za naplatu pouzećem' : 'Naplata u radnji'}</span>
          <span className="font-display text-2xl font-bold tabular-nums">{formatRsd(order.total)}</span>
        </div>
        {kurir && order.deliveryFee === null ? (
          <p className="text-sm text-ink/60">Dostavu kupac plaća kuriru po cenovniku kurirske službe.</p>
        ) : null}
      </section>

      <footer className="mt-8 border-t border-ink/15 pt-3 text-center text-sm text-ink/60">
        Hvala što kupujete u UNA Zdrava Hrana!
      </footer>
    </article>
  )
}
