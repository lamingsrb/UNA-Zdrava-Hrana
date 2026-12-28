// Praćenje porudžbine. Token se čita redom: iz kolačića koji middleware postavi pri otvaranju linka
// iz potvrde (posle čega ?t= nestaje iz adrese), iz ?t= kao rezerve, a za prijavljenog kupca iz
// njegovog naloga. Bez ispravnog tokena odgovor je uvek „nije pronađena": ne otkriva se da li broj
// porudžbine postoji.
import type { Metadata } from 'next'
import { cookies } from 'next/headers'
import { notFound } from 'next/navigation'
import { ExternalLink, Mail, MapPin, Phone, Scale, Store, Truck } from 'lucide-react'
import { OrderActions } from '@/components/shop/checkout/OrderActions'
import { OrderStatusPill } from '@/components/shop/checkout/OrderStatusPill'
import { OrderSuccessHero } from '@/components/shop/checkout/OrderSuccessHero'
import { OrderTimeline } from '@/components/shop/checkout/OrderTimeline'
import { TrackingAutoRefresh } from '@/components/shop/checkout/TrackingAutoRefresh'
import { customerStatusText, isOrderOpen, paymentLabel } from '@/components/shop/checkout/checkout-helpers'
import { ProductImage } from '@/components/shop/ui/ProductImage'
import { ShopUnavailable } from '@/components/shop/ui/ShopUnavailable'
import { getCustomer } from '@/lib/shop/auth'
import { ownerTrackingToken } from '@/lib/shop/customer-account'
import { isShopConfigured } from '@/lib/shop/db'
import { ShopError } from '@/lib/shop/errors'
import { formatDateTime, formatPhoneDisplay, formatQty, formatRsd, itemsLabel, keepUnits, orderCodeLabel, unitSuffix } from '@/lib/shop/format'
import { getPublicOrder } from '@/lib/shop/orders'
import type { CustomerUser, PublicOrderView, Substitution } from '@/lib/shop/types'
import { orderTrackingPath, orderTrackingUrl, trackingCookieName } from '@/lib/shop/urls'
import { SITE_URL, site } from '@/lib/site'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Porudžbina',
  description: 'Status vaše porudžbine u UNA prodavnici zdrave hrane.',
  robots: { index: false, follow: false },
  referrer: 'same-origin',
}

const CODE_RE = /^\d{1,9}$/
const TOKEN_RE = /^[A-Za-z0-9_-]{16,128}$/
const FRESH_MS = 30 * 60 * 1000

const CARD = 'min-w-0 rounded-[24px] bg-white p-4 ring-1 ring-forest-900/[0.06] sm:p-6'
const TITLE = 'font-display text-xl font-semibold leading-tight text-forest-900 sm:text-2xl'

const SUBSTITUTION: Record<Substitution, string> = {
  pozovi: 'Ako nečega nema, zovemo vas.',
  zameni: 'Ako nečega nema, menjamo najsličnijim.',
  izostavi: 'Ako nečega nema, izostavljamo.',
}

type LoadResult =
  | { kind: 'ok'; order: PublicOrderView; token: string }
  | { kind: 'not_found' }
  | { kind: 'unavailable' }

// U log ide samo vrsta greške, nikad token, ime ili telefon kupca.
function describeError(err: unknown): string {
  if (err instanceof ShopError) return `${err.code} (${err.status})`
  if (err instanceof Error) {
    const code = (err as { code?: unknown }).code
    return typeof code === 'string' ? `${err.name} ${code}` : err.name
  }
  return 'nepoznata greška'
}

async function tryToken(code: number, token: string): Promise<PublicOrderView | null> {
  try {
    return await getPublicOrder(code, token)
  } catch (err) {
    if (err instanceof ShopError && err.status === 404) return null
    throw err
  }
}

async function safeCustomer(): Promise<CustomerUser | null> {
  try {
    return await getCustomer()
  } catch {
    return null
  }
}

async function loadOrder(code: number, cookieToken: string | null, queryToken: string | null): Promise<LoadResult> {
  if (!isShopConfigured()) return { kind: 'unavailable' }
  const candidates: string[] = []
  if (cookieToken && TOKEN_RE.test(cookieToken)) candidates.push(cookieToken)
  if (queryToken && TOKEN_RE.test(queryToken) && candidates.indexOf(queryToken) === -1) candidates.push(queryToken)
  try {
    for (let i = 0; i < candidates.length; i += 1) {
      const order = await tryToken(code, candidates[i])
      if (order) return { kind: 'ok', order, token: candidates[i] }
    }
    const customer = await safeCustomer()
    if (customer) {
      const ownerToken = await ownerTrackingToken(code, customer.id)
      if (ownerToken) {
        const order = await tryToken(code, ownerToken)
        if (order) return { kind: 'ok', order, token: ownerToken }
      }
    }
    return { kind: 'not_found' }
  } catch (err) {
    console.error('[prodavnica/porudzbina] praćenje nije učitano:', describeError(err))
    return { kind: 'unavailable' }
  }
}

function deliveryFeeText(order: PublicOrderView): string {
  if (order.deliveryMethod === 'preuzimanje') return 'bez troška'
  if (order.deliveryFee === null) return 'plaćate kuriru'
  if (order.deliveryFee === 0) return 'besplatna'
  return formatRsd(order.deliveryFee)
}

function TotalsRow({ label, value, note }: { label: string; value: string; note?: string | null }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-4">
      <dt className="text-forest-900/70">{label}</dt>
      <dd className="text-right font-bold tabular-nums text-forest-900">{value}</dd>
      {note ? <dd className="w-full text-[13px] leading-snug text-forest-900/60">{note}</dd> : null}
    </div>
  )
}

export default async function OrderTrackingPage({
  params,
  searchParams,
}: {
  params: { code: string }
  searchParams: { [key: string]: string | string[] | undefined }
}) {
  if (!CODE_RE.test(params.code)) notFound()
  const code = Number(params.code)
  const cookieToken = cookies().get(trackingCookieName(code))?.value ?? null
  const queryToken = typeof searchParams.t === 'string' ? searchParams.t : null

  const result = await loadOrder(code, cookieToken, queryToken)
  if (result.kind === 'not_found') notFound()
  if (result.kind === 'unavailable') {
    return (
      <div className="container-shop py-8">
        <ShopUnavailable
          title="Praćenje porudžbine je trenutno nedostupno"
          message="Ne možemo da učitamo porudžbinu u ovom trenutku. Pokušajte ponovo za nekoliko minuta ili nas pozovite i navedite broj porudžbine."
          retryHref={orderTrackingPath(code)}
        />
      </div>
    )
  }

  const { order, token } = result
  const codeLabel = orderCodeLabel(order.code)
  const kurir = order.deliveryMethod === 'kurir'
  const open = isOrderOpen(order.status)
  const createdMs = Date.parse(order.createdAt)
  const fresh = order.status === 'nova' && !Number.isNaN(createdMs) && Date.now() - createdMs < FRESH_MS
  const preparing = order.status === 'nova' || order.status === 'u_pripremi'
  const unweighed =
    preparing && order.items.some((item) => item.unit === 'kg' && item.status === 'ok' && item.packedQuantity === null)
  const subtotalChanged = Math.abs(order.originalSubtotal - order.subtotal) >= 0.01
  const showShipment = kurir && Boolean(order.trackingNumber || order.shipmentEvents.length || (order.status === 'poslata' && order.courierName))
  const phoneHref = `tel:${site.phones.landline.e164}`
  const phoneLink = (
    <a href={phoneHref} className="whitespace-nowrap font-bold underline underline-offset-2">
      {site.phones.landline.display}
    </a>
  )
  const reorder: { productId: number; quantity: number }[] = []
  order.items.forEach((item) => {
    if (item.productId !== null && item.status === 'ok') reorder.push({ productId: item.productId, quantity: item.quantity })
  })

  return (
    <div className="container-shop pb-8 pt-3 lg:pb-16 lg:pt-8">
      {fresh ? <OrderSuccessHero firstName={order.firstName} code={order.code} method={order.deliveryMethod} /> : null}

      <div className="grid gap-3 sm:gap-4 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start lg:gap-6">
        <div className="min-w-0 space-y-3 sm:space-y-4">
          <section aria-labelledby="order-heading" className={CARD}>
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
              <h1 id="order-heading" className="font-display text-[22px] font-semibold leading-tight text-forest-900 sm:text-3xl">
                Porudžbina{' '}
                <span data-testid="order-code" className="whitespace-nowrap">
                  {codeLabel}
                </span>
              </h1>
              <OrderStatusPill status={order.status} method={order.deliveryMethod} size="lg" testId="order-status" />
            </div>
            <p className="mt-2 font-sans text-[15px] leading-relaxed text-forest-900/80 sm:text-base">
              {customerStatusText(order.status, order.deliveryMethod)}
            </p>
            <div className="mt-5">
              <OrderTimeline
                status={order.status}
                deliveryMethod={order.deliveryMethod}
                createdAt={order.createdAt}
                confirmedAt={order.confirmedAt}
                packedAt={order.packedAt}
                shippedAt={order.shippedAt}
                deliveredAt={order.deliveredAt}
                cancelledAt={order.cancelledAt}
                returnedAt={order.returnedAt}
              />
            </div>

            {order.status === 'otkazana' && order.cancelReason ? (
              <p className="mt-5 break-words rounded-2xl bg-forest-900/[0.05] px-4 py-3 font-sans text-sm text-forest-900">{order.cancelReason}</p>
            ) : null}
            {order.status === 'vracena' ? (
              <p className="mt-5 rounded-2xl bg-rose-50 px-4 py-3 font-sans text-sm text-rose-900">Pozovite nas na {phoneLink} da dogovorimo dalje.</p>
            ) : null}
          </section>

          {showShipment ? (
            <section aria-labelledby="order-parcel-title" className={CARD}>
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                <h2 id="order-parcel-title" className={TITLE}>
                  Paket
                </h2>
                <p className="font-sans text-sm font-semibold text-forest-900/70">{order.courierName || 'Kurirska služba'}</p>
              </div>
              {order.trackingNumber ? (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-leaf-50 px-4 py-2.5">
                  <p className="min-w-0 font-sans text-sm text-forest-900/70">
                    Broj pošiljke{' '}
                    <span className="block select-all break-all text-base font-extrabold tracking-wide text-forest-900">{order.trackingNumber}</span>
                  </p>
                  {order.trackingUrl ? (
                    <a
                      href={order.trackingUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-leaf-700 px-4 font-sans text-sm font-bold text-white hover:bg-leaf-800"
                    >
                      Prati kod kurira
                      <ExternalLink className="h-4 w-4" aria-hidden="true" />
                    </a>
                  ) : null}
                </div>
              ) : null}
              {order.shipmentEvents.length ? (
                <ol className="mt-4 space-y-3" aria-label="Kretanje paketa" data-testid="order-parcel-events">
                  {order.shipmentEvents.map((event, i) => (
                    <li key={`${event.at}-${event.code}`} className="flex gap-3 font-sans">
                      <span aria-hidden="true" className={`mt-1.5 h-2.5 w-2.5 flex-none rounded-full ${i === 0 ? 'bg-honey-400 ring-4 ring-honey-100' : 'bg-forest-900/20'}`} />
                      <p className="min-w-0 text-sm">
                        <span className={i === 0 ? 'font-bold text-forest-900' : 'font-semibold text-forest-900/75'}>
                          {[event.description || event.code, event.place].filter(Boolean).join(', ')}
                        </span>
                        <span className="block text-[13px] tabular-nums text-forest-900/60">{formatDateTime(event.at)}</span>
                      </p>
                    </li>
                  ))}
                </ol>
              ) : null}
            </section>
          ) : null}

          <section aria-labelledby="order-items-title" className={CARD}>
            <div className="flex items-baseline justify-between gap-3">
              <h2 id="order-items-title" className={TITLE}>
                Šta ste poručili
              </h2>
              <p className="font-sans text-sm text-forest-900/60">{itemsLabel(order.itemCount)}</p>
            </div>

            <ul className="mt-2 divide-y divide-forest-900/[0.07]">
              {order.items.map((item, i) => {
                const missing = item.status === 'nedostaje'
                const estimate = preparing && !missing && item.unit === 'kg' && item.packedQuantity === null
                const packedNote =
                  !missing &&
                  item.packedQuantity !== null &&
                  (item.unit === 'kg' || Math.abs(item.packedQuantity - item.quantity) > 0.0005)
                    ? `${item.unit === 'kg' ? 'izmereno' : 'spakovano'} ${formatQty(item.packedQuantity, item.unit)}`
                    : null
                return (
                  <li key={`${i}-${item.name}`} className="flex items-center gap-3 py-3">
                    <ProductImage
                      imageId={item.imageId}
                      name={item.name}
                      tone={item.categoryTone}
                      icon={item.categoryIcon}
                      unit={item.unit}
                      variant="t"
                      compact
                      className={`h-14 w-14 flex-none rounded-2xl ${missing ? 'opacity-50 grayscale' : ''}`}
                    />
                    <div className="min-w-0 flex-1 font-sans">
                      <p className={`text-[15px] font-bold leading-snug ${missing ? 'text-forest-900/50 line-through' : 'text-forest-900'}`}>{keepUnits(item.name)}</p>
                      <p className="text-[13px] tabular-nums text-forest-900/65">
                        {formatQty(item.quantity, item.unit)}, {formatRsd(item.unitPrice)} {unitSuffix(item.unit)}
                        {packedNote ? <span className="font-bold text-leaf-800">, {packedNote}</span> : null}
                      </p>
                      {missing ? <p className="text-[13px] font-bold text-rose-700">Nije bilo na stanju, ne naplaćuje se</p> : null}
                    </div>
                    <p className="flex-none text-right font-sans text-[15px] font-extrabold tabular-nums text-forest-900">
                      {missing ? '' : `${estimate ? 'oko ' : ''}${formatRsd(item.lineTotal)}`}
                    </p>
                  </li>
                )
              })}
            </ul>

            <dl className="space-y-2 border-t border-forest-900/10 pt-4 font-sans text-[15px]">
              <TotalsRow
                label="Roba"
                value={formatRsd(order.subtotal)}
                note={subtotalChanged ? `Pri poručivanju ${formatRsd(order.originalSubtotal)}, usklađeno pri pakovanju.` : null}
              />
              <TotalsRow label={kurir ? 'Dostava' : 'Preuzimanje u radnji'} value={deliveryFeeText(order)} />
              <div className="flex items-baseline justify-between gap-4 pt-1">
                <dt className="text-lg font-extrabold text-forest-900">Ukupno</dt>
                <dd className="text-2xl font-extrabold tabular-nums tracking-tight text-forest-900">
                  {unweighed ? 'oko ' : ''}
                  {formatRsd(order.total)}
                </dd>
              </div>
            </dl>
            <p className="mt-2 font-sans text-sm text-forest-900/70">{paymentLabel(order.paymentMethod)}.</p>
            {unweighed ? (
              <p className="mt-3 flex gap-2 font-sans text-sm leading-snug text-forest-900/70">
                <Scale className="mt-px h-4 w-4 flex-none text-leaf-700" aria-hidden="true" />
                Robu na meru merimo pri pakovanju. Tačan iznos vidite ovde čim porudžbina bude spakovana.
              </p>
            ) : null}
          </section>
        </div>

        <aside aria-label="Detalji porudžbine" className="min-w-0 space-y-3 sm:space-y-4">
          <section aria-label="Radnje" className={CARD}>
            <OrderActions
              code={order.code}
              codeLabel={codeLabel}
              url={`${SITE_URL}${orderTrackingUrl(order.code, token)}`}
              canCancel={order.canCancel}
              lines={reorder}
            />
          </section>

          <section aria-labelledby="order-delivery-title" className={CARD}>
            <h2 id="order-delivery-title" className={`flex items-center gap-2.5 ${TITLE}`}>
              {kurir ? <Truck className="h-5 w-5 text-leaf-700" aria-hidden="true" /> : <Store className="h-5 w-5 text-leaf-700" aria-hidden="true" />}
              {kurir ? 'Dostava na adresu' : 'Preuzimanje u radnji'}
            </h2>
            {kurir ? (
              <address className="mt-3 font-sans text-[15px] not-italic leading-relaxed text-forest-900/80">
                <span className="block font-bold text-forest-900">
                  {order.firstName} {order.lastName}
                </span>
                {order.address ? <span className="block break-words">{order.address}</span> : null}
                {order.postalCode || order.city ? <span className="block">{[order.postalCode, order.city].filter(Boolean).join(' ')}</span> : null}
              </address>
            ) : (
              <address className="mt-3 font-sans text-[15px] not-italic leading-relaxed text-forest-900/80">
                <span className="block font-bold text-forest-900">
                  {site.address.street}, {site.address.landmarkInline}
                </span>
                <span className="block">
                  {site.hours.weekdays.label} {site.hours.weekdays.opens}–{site.hours.weekdays.closes}
                </span>
                <span className="block">
                  {site.hours.sunday.label} {site.hours.sunday.opens}–{site.hours.sunday.closes}
                </span>
                <a
                  href={site.maps.directionsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-1 inline-flex min-h-[44px] items-center gap-2 text-sm font-bold text-leaf-800"
                >
                  <MapPin className="h-4 w-4" aria-hidden="true" />
                  Putanja do radnje
                  <span className="sr-only">(otvara se u novom prozoru)</span>
                </a>
              </address>
            )}
            {order.phone || order.email ? (
              <p className="mt-2 break-words font-sans text-sm text-forest-900/70">{[order.phone ? formatPhoneDisplay(order.phone) : '', order.email].filter(Boolean).join(', ')}</p>
            ) : null}
            {preparing ? <p className="mt-2 font-sans text-sm text-forest-900/70">{SUBSTITUTION[order.substitution]}</p> : null}
            {order.note ? (
              <p className="mt-3 whitespace-pre-line break-words rounded-2xl bg-honey-100 px-4 py-3 font-sans text-sm text-forest-900">{order.note}</p>
            ) : null}
          </section>

          <section aria-labelledby="order-help-title" className={CARD}>
            <h2 id="order-help-title" className={TITLE}>
              Pitanje ili izmena?
            </h2>
            <p className="mt-1 font-sans text-sm text-forest-900/70">Navedite broj {codeLabel}.</p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <a href={phoneHref} className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-leaf-100 px-3 font-sans text-[15px] font-bold text-leaf-900 hover:bg-leaf-200">
                <Phone className="h-[18px] w-[18px]" aria-hidden="true" />
                {site.phones.landline.display}
              </a>
              <a
                href={`mailto:${site.email}?subject=${encodeURIComponent(`Porudžbina ${codeLabel}`)}`}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full px-3 font-sans text-[15px] font-bold text-forest-900 ring-1 ring-inset ring-forest-900/15 hover:bg-leaf-50"
              >
                <Mail className="h-[18px] w-[18px]" aria-hidden="true" />
                Pišite nam
              </a>
            </div>
          </section>
        </aside>
      </div>

      {open ? <TrackingAutoRefresh /> : null}
    </div>
  )
}
