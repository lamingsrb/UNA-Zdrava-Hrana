// Praćenje porudžbine. Token se čita redom: iz kolačića koji middleware postavi pri otvaranju linka
// iz potvrde (posle čega ?t= nestaje iz adrese), iz ?t= kao rezerve, a za prijavljenog kupca iz
// njegovog naloga. Bez ispravnog tokena odgovor je uvek „nije pronađena" — ne otkriva se da li broj
// porudžbine postoji.
import type { Metadata } from 'next'
import Link from 'next/link'
import { cookies } from 'next/headers'
import { notFound } from 'next/navigation'
import { AlertCircle, ArrowLeft, Clock, ExternalLink, Info, Mail, MapPin, Phone, Scale, Store, Truck } from 'lucide-react'
import { CopyTrackingLink } from '@/components/shop/checkout/CopyTrackingLink'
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
import {
  deliveryMethodLabel,
  formatDateTime,
  formatPhoneDisplay,
  formatQty,
  formatRsd,
  itemsLabel,
  orderCodeLabel,
  unitSuffix,
} from '@/lib/shop/format'
import { getPublicOrder } from '@/lib/shop/orders'
import type { CustomerUser, PublicOrderView } from '@/lib/shop/types'
import { ACCOUNT_URL, SHOP_BASE, orderTrackingPath, orderTrackingUrl, trackingCookieName } from '@/lib/shop/urls'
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

const CARD = 'min-w-0 rounded-3xl border border-cream-200 bg-paper p-5 shadow-soft sm:p-7'

type LoadResult =
  | { kind: 'ok'; order: PublicOrderView; token: string }
  | { kind: 'not_found' }
  | { kind: 'unavailable' }

// U log ide samo vrsta greške — nikad token, ime ili telefon kupca.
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
  if (order.deliveryMethod === 'preuzimanje') return 'Bez troška'
  if (order.deliveryFee === null) return 'Plaća se kuriru'
  if (order.deliveryFee === 0) return 'Besplatna'
  return formatRsd(order.deliveryFee)
}

function TotalsRow({ label, value, note }: { label: string; value: string; note?: string | null }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5">
      <dt className="text-ink/65">{label}</dt>
      <dd className="font-semibold text-forest-900">{value}</dd>
      {note ? <dd className="w-full text-xs leading-relaxed text-ink/55">{note}</dd> : null}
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
      <div className="container-custom py-8 sm:py-12">
        <ShopUnavailable
          title="Praćenje porudžbine je trenutno nedostupno"
          message="Ne možemo da učitamo porudžbinu u ovom trenutku. Pokušajte ponovo za nekoliko minuta ili nas pozovite i navedite broj porudžbine."
          retryHref={orderTrackingPath(code)}
        />
      </div>
    )
  }

  const { order, token } = result
  const customer = await safeCustomer()
  const codeLabel = orderCodeLabel(order.code)
  const kurir = order.deliveryMethod === 'kurir'
  const open = isOrderOpen(order.status)
  const createdMs = Date.parse(order.createdAt)
  const fresh = order.status === 'nova' && !Number.isNaN(createdMs) && Date.now() - createdMs < FRESH_MS
  const preparing = order.status === 'nova' || order.status === 'u_pripremi'
  const unweighed =
    preparing && order.items.some((item) => item.unit === 'kg' && item.status === 'ok' && item.packedQuantity === null)
  const subtotalChanged = Math.abs(order.originalSubtotal - order.subtotal) >= 0.01
  const showShipment =
    kurir && (order.status === 'poslata' || order.status === 'isporucena') && Boolean(order.courierName || order.trackingNumber)
  const feeNote =
    kurir && order.deliveryFee === null
      ? `Troškove dostave plaćate kuriru prilikom preuzimanja, po cenovniku kurirske službe${
          order.courierName ? ` (${order.courierName})` : ''
        }.`
      : null
  const trackingUrl = `${SITE_URL}${orderTrackingUrl(order.code, token)}`
  const phoneHref = `tel:${site.phones.landline.e164}`

  return (
    <div className="container-custom py-8 sm:py-12">
      <Link
        href={customer ? ACCOUNT_URL : SHOP_BASE}
        className="mb-4 inline-flex min-h-[44px] items-center gap-2 font-sans text-sm font-semibold text-leaf-800 transition hover:text-leaf-900 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-leaf-500/30"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        {customer ? 'Sve moje porudžbine' : 'Nazad u prodavnicu'}
      </Link>

      {fresh ? (
        <OrderSuccessHero
          firstName={order.firstName}
          code={order.code}
          method={order.deliveryMethod}
          hasWeighted={order.hasWeighted}
        />
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start lg:gap-8">
        <div className="min-w-0 space-y-6">
          <section aria-labelledby="order-heading" className={CARD}>
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="eyebrow text-xs text-leaf-700">
                  <span className="eyebrow-dot" aria-hidden="true" />
                  Praćenje porudžbine
                </p>
                <h1
                  id="order-heading"
                  className="mt-2 font-display text-3xl font-semibold leading-tight text-forest-900 sm:text-4xl"
                >
                  Porudžbina{' '}
                  <span data-testid="order-code" className="whitespace-nowrap">
                    {codeLabel}
                  </span>
                </h1>
                <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 font-sans text-sm text-ink/60">
                  <Clock className="h-4 w-4 flex-none" aria-hidden="true" />
                  <span>Poručeno {formatDateTime(order.createdAt)}</span>
                  <span aria-hidden="true">·</span>
                  <span>{deliveryMethodLabel(order.deliveryMethod)}</span>
                </p>
              </div>
              <OrderStatusPill status={order.status} method={order.deliveryMethod} size="lg" testId="order-status" />
            </div>

            <p className="mt-5 font-sans text-base leading-relaxed text-forest-900 sm:text-lg">
              {customerStatusText(order.status, order.deliveryMethod)}
            </p>
            {open ? (
              <p className="mt-2 inline-flex items-center gap-2 font-sans text-xs text-ink/55">
                <span className="relative flex h-2 w-2" aria-hidden="true">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-leaf-400 opacity-60 motion-reduce:hidden" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-leaf-500" />
                </span>
                Status se osvežava automatski.
              </p>
            ) : null}

            <div className="mt-7 border-t border-cream-200 pt-7">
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

            {order.status === 'otkazana' ? (
              <div className="mt-7 flex gap-3 rounded-2xl border border-stone-200 bg-stone-50 p-4 font-sans text-sm leading-relaxed text-stone-800">
                <AlertCircle className="mt-0.5 h-5 w-5 flex-none text-stone-600" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="font-semibold">Porudžbina je otkazana.</p>
                  {order.cancelReason ? <p className="mt-1 break-words">Razlog: {order.cancelReason}</p> : null}
                  <p className="mt-1">
                    Ako mislite da je došlo do greške, pozovite nas na{' '}
                    <a href={phoneHref} className="whitespace-nowrap font-semibold text-forest-900 underline underline-offset-2">
                      {site.phones.landline.display}
                    </a>
                    .
                  </p>
                </div>
              </div>
            ) : null}

            {order.status === 'vracena' ? (
              <div className="mt-7 flex gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 font-sans text-sm leading-relaxed text-rose-900">
                <AlertCircle className="mt-0.5 h-5 w-5 flex-none text-rose-600" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="font-semibold">Pošiljka je vraćena prodavnici.</p>
                  <p className="mt-1">
                    Pozovite nas na{' '}
                    <a href={phoneHref} className="whitespace-nowrap font-semibold underline underline-offset-2">
                      {site.phones.landline.display}
                    </a>{' '}
                    da dogovorimo dalje korake.
                  </p>
                </div>
              </div>
            ) : null}

            {showShipment ? (
              <div className="mt-7 rounded-2xl border border-sky-200 bg-sky-50/70 p-4 font-sans">
                <dl className="grid gap-4 sm:grid-cols-2">
                  {order.courierName ? (
                    <div>
                      <dt className="text-xs font-semibold uppercase tracking-wide text-sky-800">Kurirska služba</dt>
                      <dd className="mt-1 flex items-center gap-2 text-sm font-semibold text-forest-900">
                        <Truck className="h-4 w-4 flex-none text-sky-700" aria-hidden="true" />
                        {order.courierName}
                      </dd>
                    </div>
                  ) : null}
                  {order.trackingNumber ? (
                    <div>
                      <dt className="text-xs font-semibold uppercase tracking-wide text-sky-800">Broj pošiljke</dt>
                      <dd className="mt-1 select-all break-all font-mono text-sm font-semibold text-forest-900">
                        {order.trackingNumber}
                      </dd>
                    </div>
                  ) : null}
                </dl>
                {order.trackingNumber ? (
                  <p className="mt-3 text-xs leading-relaxed text-ink/60">
                    Sa brojem pošiljke kretanje paketa možete proveriti i kod kurirske službe.
                  </p>
                ) : null}
              </div>
            ) : null}
          </section>

          <section aria-labelledby="order-items-title" className={CARD}>
            <div className="flex items-baseline justify-between gap-3">
              <h2 id="order-items-title" className="font-display text-xl font-semibold text-forest-900 sm:text-2xl">
                Artikli
              </h2>
              <p className="font-sans text-sm text-ink/55">{itemsLabel(order.itemCount)}</p>
            </div>

            {unweighed ? (
              <p className="mt-4 flex gap-2.5 rounded-2xl bg-honey-50 p-3.5 font-sans text-sm leading-relaxed text-honey-900 ring-1 ring-honey-200">
                <Scale className="mt-0.5 h-4 w-4 flex-none" aria-hidden="true" />
                <span>
                  Artikle na meru merimo pri pakovanju. Iznosi označeni sa ≈ su okvirni — tačan iznos vidite ovde
                  posle merenja.
                </span>
              </p>
            ) : null}

            <ul className="mt-2 divide-y divide-cream-200">
              {order.items.map((item, i) => {
                const missing = item.status === 'nedostaje'
                const estimate = preparing && !missing && item.unit === 'kg' && item.packedQuantity === null
                const packedNote =
                  !missing &&
                  item.packedQuantity !== null &&
                  (item.unit === 'kg' || Math.abs(item.packedQuantity - item.quantity) > 0.0005)
                    ? `${item.unit === 'kg' ? 'Izmereno' : 'Spakovano'}: ${formatQty(item.packedQuantity, item.unit)}`
                    : null
                return (
                  <li key={`${i}-${item.name}`} className="flex gap-3 py-4 sm:gap-4">
                    <ProductImage
                      imageId={item.imageId}
                      name={item.name}
                      variant="t"
                      compact
                      className={`h-14 w-14 flex-none overflow-hidden rounded-2xl sm:h-16 sm:w-16 ${
                        missing ? 'opacity-50 grayscale' : ''
                      }`}
                    />
                    <div className="min-w-0 flex-1 font-sans">
                      <p
                        className={`text-sm font-semibold leading-snug sm:text-base ${
                          missing ? 'text-ink/50 line-through decoration-ink/30' : 'text-forest-900'
                        }`}
                      >
                        {item.name}
                      </p>
                      <p className="mt-0.5 text-xs text-ink/60 sm:text-sm">
                        {formatQty(item.quantity, item.unit)} · {formatRsd(item.unitPrice)} {unitSuffix(item.unit)}
                      </p>
                      {missing ? (
                        <p className="mt-1.5 inline-flex items-center gap-1.5 rounded-full bg-stone-100 px-2.5 py-0.5 text-xs font-semibold text-stone-700">
                          <Info className="h-3.5 w-3.5" aria-hidden="true" />
                          Nije bilo na stanju
                        </p>
                      ) : null}
                      {packedNote ? <p className="mt-1 text-xs font-semibold text-leaf-800">{packedNote}</p> : null}
                      {estimate ? (
                        <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-semibold text-honey-800">
                          <Scale className="h-3.5 w-3.5" aria-hidden="true" />
                          Tačan iznos posle merenja
                        </p>
                      ) : null}
                    </div>
                    <p className="flex-none text-right font-sans text-sm font-bold sm:text-base">
                      {missing ? (
                        <>
                          <span className="text-ink/40 line-through" aria-hidden="true">
                            {formatRsd(item.lineTotal)}
                          </span>
                          <span className="sr-only">Nije naplaćeno</span>
                        </>
                      ) : (
                        <span className="text-forest-900">
                          {estimate ? '≈ ' : ''}
                          {formatRsd(item.lineTotal)}
                        </span>
                      )}
                    </p>
                  </li>
                )
              })}
            </ul>

            <dl className="mt-1 space-y-2.5 border-t border-cream-200 pt-5 font-sans text-sm">
              <TotalsRow
                label="Međuzbir"
                value={formatRsd(order.subtotal)}
                note={
                  subtotalChanged
                    ? `Prvobitno ${formatRsd(order.originalSubtotal)} — iznos je usklađen pri pakovanju.`
                    : null
                }
              />
              <TotalsRow label="Dostava" value={deliveryFeeText(order)} note={feeNote} />
              <div className="flex items-baseline justify-between gap-4 border-t border-cream-200 pt-3">
                <dt className="font-display text-lg font-semibold text-forest-900">Ukupno</dt>
                <dd className="font-display text-2xl font-semibold text-forest-900">
                  {unweighed ? '≈ ' : ''}
                  {formatRsd(order.total)}
                </dd>
              </div>
              <TotalsRow label="Plaćanje" value={paymentLabel(order.paymentMethod)} />
            </dl>
          </section>
        </div>

        <aside aria-label="Detalji porudžbine" className="min-w-0 space-y-6">
          <section aria-labelledby="order-delivery-title" className={CARD}>
            <h2
              id="order-delivery-title"
              className="flex items-center gap-2.5 font-display text-lg font-semibold text-forest-900 sm:text-xl"
            >
              <span className="flex h-9 w-9 flex-none items-center justify-center rounded-xl bg-leaf-50 text-leaf-700 ring-1 ring-leaf-100">
                {kurir ? <Truck className="h-5 w-5" aria-hidden="true" /> : <Store className="h-5 w-5" aria-hidden="true" />}
              </span>
              {kurir ? 'Dostava na adresu' : 'Preuzimanje u radnji'}
            </h2>

            {kurir ? (
              <address className="mt-4 font-sans text-sm not-italic leading-relaxed text-ink/80">
                <span className="block font-semibold text-forest-900">
                  {order.firstName} {order.lastName}
                </span>
                {order.address ? <span className="block break-words">{order.address}</span> : null}
                {order.postalCode || order.city ? (
                  <span className="block">{[order.postalCode, order.city].filter(Boolean).join(' ')}</span>
                ) : null}
              </address>
            ) : (
              <>
                <address className="mt-4 flex gap-2.5 font-sans text-sm not-italic leading-relaxed text-ink/80">
                  <MapPin className="mt-0.5 h-4 w-4 flex-none text-leaf-700" aria-hidden="true" />
                  <span>
                    <span className="block font-semibold text-forest-900">{site.name}</span>
                    <span className="block">
                      {site.address.street}, {site.address.landmarkInline}
                    </span>
                    <span className="block">
                      {site.address.postalCode} {site.address.city}
                    </span>
                  </span>
                </address>
                <dl className="mt-4 space-y-1.5 rounded-2xl bg-cream-100/70 p-3.5 font-sans text-sm">
                  <div className="flex justify-between gap-3">
                    <dt className="text-ink/65">{site.hours.weekdays.label}</dt>
                    <dd className="font-semibold text-forest-900">
                      {site.hours.weekdays.opens} – {site.hours.weekdays.closes}
                    </dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-ink/65">{site.hours.sunday.label}</dt>
                    <dd className="font-semibold text-forest-900">
                      {site.hours.sunday.opens} – {site.hours.sunday.closes}
                    </dd>
                  </div>
                </dl>
                <a
                  href={site.maps.directionsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-3 inline-flex min-h-[44px] items-center gap-2 font-sans text-sm font-semibold text-leaf-800 underline-offset-4 transition hover:text-leaf-900 hover:underline focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-leaf-500/30"
                >
                  Putanja do radnje
                  <ExternalLink className="h-4 w-4" aria-hidden="true" />
                  <span className="sr-only">(otvara se u novom prozoru)</span>
                </a>
              </>
            )}

            <dl className="mt-4 space-y-2 border-t border-cream-200 pt-4 font-sans text-sm text-ink/80">
              <div className="flex items-center gap-2.5">
                <dt>
                  <Phone className="h-4 w-4 text-ink/45" aria-hidden="true" />
                  <span className="sr-only">Telefon</span>
                </dt>
                <dd>{formatPhoneDisplay(order.phone)}</dd>
              </div>
              {order.email ? (
                <div className="flex items-center gap-2.5">
                  <dt>
                    <Mail className="h-4 w-4 text-ink/45" aria-hidden="true" />
                    <span className="sr-only">E-pošta</span>
                  </dt>
                  <dd className="min-w-0 break-all">{order.email}</dd>
                </div>
              ) : null}
            </dl>
          </section>

          {order.note ? (
            <section aria-labelledby="order-note-title" className={CARD}>
              <h2 id="order-note-title" className="font-display text-lg font-semibold text-forest-900">
                Vaša napomena
              </h2>
              <p className="mt-2 whitespace-pre-line break-words font-sans text-sm leading-relaxed text-ink/75">
                {order.note}
              </p>
            </section>
          ) : null}

          <CopyTrackingLink url={trackingUrl} codeLabel={codeLabel} />

          <section
            aria-labelledby="order-help-title"
            className="relative overflow-hidden rounded-3xl bg-forest-900 p-5 text-cream-50 shadow-soft sm:p-7"
          >
            <span aria-hidden="true" className="glow-blob -right-16 -top-16 h-40 w-40 bg-leaf-500/25" />
            <h2 id="order-help-title" className="relative font-display text-lg font-semibold sm:text-xl">
              Pitanja o porudžbini?
            </h2>
            <p className="relative mt-1.5 font-sans text-sm leading-relaxed text-cream-100/75">
              Pozovite nas ili pišite i navedite broj porudžbine{' '}
              <strong className="whitespace-nowrap font-semibold text-cream-50">{codeLabel}</strong>.
            </p>
            <div className="relative mt-4 flex flex-col gap-2">
              <a
                href={phoneHref}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-cream-50 px-5 font-sans text-sm font-bold text-forest-900 transition hover:bg-white focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-leaf-400/40"
              >
                <Phone className="h-4 w-4" aria-hidden="true" />
                {site.phones.landline.display}
              </a>
              <a
                href={`mailto:${site.email}?subject=${encodeURIComponent(`Porudžbina ${codeLabel}`)}`}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full border border-white/20 px-5 font-sans text-sm font-bold text-cream-50 transition hover:border-white/40 hover:bg-white/5 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-leaf-400/40"
              >
                <Mail className="h-4 w-4 flex-none" aria-hidden="true" />
                <span className="truncate">{site.email}</span>
              </a>
            </div>
          </section>
        </aside>
      </div>

      {open ? <TrackingAutoRefresh /> : null}
    </div>
  )
}
