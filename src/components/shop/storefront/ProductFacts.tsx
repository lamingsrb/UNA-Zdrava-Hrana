// Podaci o artiklu ispod kupovine, u delovima koji se otvaraju dodirom (<details>, bez JavaScript-a).
// Deklaracija se prikazuje samo ako je upisana; kad nije, kupac dobija telefon umesto prećutkivanja.
import { ChevronDown } from 'lucide-react'
import type { ReactNode } from 'react'
import { deliveryFeeSentence, formatNumber, formatRsd } from '@/lib/shop/format'
import type { ProductDetail, PublicSettings } from '@/lib/shop/types'
import { site } from '@/lib/site'

function Part({ title, open = false, children }: { title: string; open?: boolean; children: ReactNode }) {
  return (
    <details open={open} className="group border-b border-forest-900/[0.07] last:border-0">
      <summary className="flex min-h-[54px] cursor-pointer list-none items-center justify-between gap-3 font-sans text-[15px] font-bold text-forest-900 [&::-webkit-details-marker]:hidden">
        {title}
        <ChevronDown className="h-5 w-5 shrink-0 text-forest-800/50 transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden="true" />
      </summary>
      <div className="pb-5 font-sans text-[15px] leading-relaxed text-forest-800/85">{children}</div>
    </details>
  )
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-6 py-1.5">
      <dt className="shrink-0 text-forest-800/60">{label}</dt>
      <dd className="min-w-0 whitespace-pre-line break-words text-right font-semibold text-forest-900">{children}</dd>
    </div>
  )
}

const NET_LABEL: Record<string, string> = { g: 'g', kg: 'kg', ml: 'ml', l: 'l', kom: 'kom' }

export function ProductFacts({ product, settings }: { product: ProductDetail; settings: PublicSettings }) {
  const hasComposition = Boolean(product.ingredients || product.allergens)
  const phone = (
    <a href={`tel:${site.phones.landline.e164}`} className="whitespace-nowrap font-bold text-leaf-700">
      {site.phones.landline.display}
    </a>
  )
  return (
    <div className="rounded-3xl bg-white px-4 ring-1 ring-forest-900/[0.06] lg:px-6">
      {product.description ? (
        <Part title="Opis" open>
          <p className="whitespace-pre-line break-words">{product.description}</p>
        </Part>
      ) : null}
      <Part title="Sastav i podaci" open={hasComposition || !product.description}>
        {hasComposition ? (
          <div className="mb-3 space-y-2">
            {product.ingredients ? (
              <p className="whitespace-pre-line break-words">
                <strong className="text-forest-900">Sastojci:</strong> {product.ingredients}
              </p>
            ) : null}
            {product.allergens ? (
              <p className="whitespace-pre-line break-words">
                <strong className="text-forest-900">Alergeni:</strong> {product.allergens}
              </p>
            ) : null}
          </div>
        ) : null}
        <dl className="text-sm">
          {product.netAmount !== null && product.netUnit ? (
            <Row label="Neto količina">
              {formatNumber(product.netAmount)} {NET_LABEL[product.netUnit] || product.netUnit}
            </Row>
          ) : product.unit === 'kg' ? (
            <Row label="Prodaja">na meru, cena za 1 kg</Row>
          ) : null}
          {product.producer || product.brand ? <Row label="Proizvođač">{product.producer || product.brand}</Row> : null}
          {product.origin ? <Row label="Poreklo">{product.origin}</Row> : null}
          {product.storage ? <Row label="Čuvanje">{product.storage}</Row> : null}
          {product.barcode ? <Row label="Bar-kod">{product.barcode}</Row> : null}
        </dl>
        {hasComposition ? null : (
          <p className="mt-2 text-sm leading-relaxed">
            Sastojke i alergene za ovaj artikal još upisujemo. Ako ste osetljivi na neki sastojak, pre poručivanja nas pozovite: {phone}.
          </p>
        )}
      </Part>
      <Part title="Dostava i plaćanje">
        <ul className="space-y-2 text-sm leading-relaxed">
          {settings.courierEnabled && !product.pickupOnly ? (
            <li>
              Šaljemo na adresu širom Srbije{settings.deliveryTimeText ? `, ${settings.deliveryTimeText}` : ''}. {deliveryFeeSentence(settings)}
            </li>
          ) : null}
          {settings.pickupEnabled ? (
            <li>
              Preuzimanje u radnji: {site.address.street}, Kragujevac. Pon–sub {site.hours.weekdays.opens}–{site.hours.weekdays.closes}, nedelja{' '}
              {site.hours.sunday.opens}–{site.hours.sunday.closes}.
            </li>
          ) : null}
          <li>Plaćate gotovinom kada preuzmete porudžbinu.</li>
          {settings.minOrder > 0 ? <li>Najmanji iznos porudžbine je {formatRsd(settings.minOrder)}.</li> : null}
        </ul>
      </Part>
    </div>
  )
}
