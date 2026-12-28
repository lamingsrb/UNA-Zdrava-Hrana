// Otpremnica koja ide kupcu u paket (A4/A5): šta je spakovano i koliko se plaća. Bez šifara, naziva
// na kasi i internih napomena; za rad u radnji služi radni list.
import { formatDate, formatPhoneDisplay, formatQty, formatRsd, orderCodeLabel } from '@/lib/shop/format'
import type { PublicSettings, StaffOrderDetail } from '@/lib/shop/types'
import { site } from '@/lib/site'
import { customerName } from '../shared'

export function PackingSlip({ order, settings }: { order: StaffOrderDetail; settings: PublicSettings | null }) {
  const kurir = order.deliveryMethod === 'kurir'
  const sellerName = (settings && settings.sellerName) || site.name
  const sellerAddress = (settings && settings.sellerAddress) || `${site.address.street}, ${site.address.postalCode} ${site.address.city}`
  const sellerPhone = formatPhoneDisplay((settings && settings.sellerPhone) || site.phones.landline.e164)
  const packed = order.items.filter((item) => item.status === 'ok')
  const missing = order.items.filter((item) => item.status === 'nedostaje')

  return (
    <article
      aria-label={`Otpremnica ${orderCodeLabel(order.code)}`}
      className="mx-auto w-full max-w-[190mm] rounded-[24px] bg-white p-6 text-ink ring-1 ring-forest-900/[0.07] sm:p-10 print:max-w-none print:rounded-none print:p-0 print:ring-0"
    >
      <header className="flex items-start justify-between gap-6 border-b-2 border-ink pb-4">
        <div>
          <p className="font-display text-2xl font-semibold tracking-tight">{site.name}</p>
          <p className="mt-1 text-sm leading-snug text-ink/70">
            {sellerName !== site.name ? (
              <>
                {sellerName}
                <br />
              </>
            ) : null}
            {sellerAddress}
            <br />
            {sellerPhone}, unazdravahrana.com
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-sm font-semibold text-ink/60">Otpremnica</p>
          <p className="text-2xl font-extrabold tabular-nums tracking-tight">{orderCodeLabel(order.code)}</p>
          <p className="text-sm text-ink/70">{formatDate(order.packedAt || order.createdAt)}</p>
        </div>
      </header>

      <section className="mt-4 text-[15px] leading-snug">
        <p className="text-lg font-extrabold">{customerName(order)}</p>
        {kurir ? (
          <p>
            {[order.address, [order.postalCode, order.city].filter(Boolean).join(' ')].filter(Boolean).join(', ')}, {formatPhoneDisplay(order.phone)}
          </p>
        ) : (
          <p>Preuzimanje u radnji</p>
        )}
      </section>

      <table className="mt-5 w-full border-collapse text-left text-[15px] print:text-[11pt]">
        <thead>
          <tr className="border-b-2 border-ink text-sm text-ink/70">
            <th scope="col" className="py-2 pr-3 font-semibold">
              Artikal
            </th>
            <th scope="col" className="py-2 pr-3 text-right font-semibold">
              Količina
            </th>
            <th scope="col" className="hidden py-2 pr-3 text-right font-semibold sm:table-cell print:table-cell">
              Cena
            </th>
            <th scope="col" className="py-2 text-right font-semibold">
              Iznos
            </th>
          </tr>
        </thead>
        <tbody>
          {packed.map((item) => (
            <tr key={item.id} className="border-b border-ink/15 align-top" style={{ breakInside: 'avoid' }}>
              <td className="py-2 pr-3 font-semibold">{item.name}</td>
              <td className="whitespace-nowrap py-2 pr-3 text-right tabular-nums">
                {formatQty(item.packedQuantity !== null ? item.packedQuantity : item.quantity, item.unit, { grams: true })}
              </td>
              <td className="hidden whitespace-nowrap py-2 pr-3 text-right tabular-nums sm:table-cell print:table-cell">
                {formatRsd(item.unitPrice)}
                {item.unit === 'kg' ? ' / kg' : ''}
              </td>
              <td className="whitespace-nowrap py-2 text-right font-semibold tabular-nums">{formatRsd(item.lineTotal)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {missing.length ? (
        <p className="mt-3 text-sm leading-relaxed text-ink/75">
          Nismo imali: {missing.map((item) => item.name).join(', ')}. To nije naplaćeno.
        </p>
      ) : null}

      <section className="ml-auto mt-5 w-full max-w-xs space-y-1 text-[15px]" style={{ breakInside: 'avoid' }}>
        <div className="flex justify-between">
          <span>Artikli</span>
          <span className="tabular-nums">{formatRsd(order.subtotal)}</span>
        </div>
        {kurir && order.deliveryFee !== null ? (
          <div className="flex justify-between">
            <span>Dostava</span>
            <span className="tabular-nums">{order.deliveryFee === 0 ? 'besplatna' : formatRsd(order.deliveryFee)}</span>
          </div>
        ) : null}
        <div className="flex items-baseline justify-between border-t-2 border-ink pt-2">
          <span className="font-extrabold">Za plaćanje</span>
          <span className="text-2xl font-extrabold tabular-nums">{formatRsd(order.total)}</span>
        </div>
        {kurir && order.deliveryFee === null ? <p className="text-sm text-ink/65">Dostavu plaćate kuriru po njegovom cenovniku.</p> : null}
      </section>

      <footer className="mt-8 border-t border-ink/15 pt-3 text-sm leading-relaxed text-ink/70" style={{ breakInside: 'avoid' }}>
        Hvala što kupujete kod nas. Ako nešto nije u redu, javite se na {sellerPhone}. Sačuvajte fiskalni račun, treba vam za reklamaciju.
      </footer>
    </article>
  )
}
