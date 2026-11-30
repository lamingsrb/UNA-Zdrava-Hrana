// Dostava i preuzimanje — kurir, rok, cena dostave i lično preuzimanje u radnji.
// Cena i rok dolaze iz podešavanja (vlasnik ih menja u Kontrolnoj tabli); ništa se ne nagađa.
import type { Metadata } from 'next'
import Link from 'next/link'
import type { ReactNode } from 'react'
import { MapPin, Store, Truck } from 'lucide-react'
import { LegalPage } from '@/components/shop/legal/LegalPage'
import { loadLegalData } from '@/components/shop/legal/legal-data'
import { formatRsd } from '@/lib/shop/format'
import { SHOP_BASE } from '@/lib/shop/urls'
import { site } from '@/lib/site'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Dostava',
  description:
    'Dostava zdrave hrane kurirom na adrese širom Srbije uz plaćanje pouzećem, ili preuzimanje porudžbine u UNA radnji u Kragujevcu.',
  alternates: { canonical: `${SHOP_BASE}/dostava` },
}

function MethodCard({
  icon,
  title,
  enabled,
  rows,
  footer,
}: {
  icon: ReactNode
  title: string
  enabled: boolean
  rows: Array<{ label: string; value: ReactNode }>
  footer?: ReactNode
}) {
  return (
    <section className="rounded-2xl border border-cream-200 bg-cream-50 p-5 font-sans text-sm sm:p-6">
      <div className="flex flex-wrap items-center gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-leaf-100 text-leaf-700 ring-1 ring-leaf-200">
          {icon}
        </span>
        <p className="!mt-0 font-display text-xl font-semibold text-forest-900">{title}</p>
        {!enabled ? (
          <span className="rounded-full bg-stone-200 px-3 py-1 text-xs font-bold text-stone-700">Trenutno nije dostupno</span>
        ) : null}
      </div>
      <dl className="mt-4 space-y-3">
        {rows.map((row) => (
          <div key={row.label}>
            <dt className="text-xs font-bold uppercase tracking-wider text-ink/45">{row.label}</dt>
            <dd className="mt-0.5 leading-relaxed text-ink/80">{row.value}</dd>
          </div>
        ))}
      </dl>
      {footer ? <div className="mt-4">{footer}</div> : null}
    </section>
  )
}

export default async function DeliveryPage() {
  const data = await loadLegalData()
  const courierRows: Array<{ label: string; value: ReactNode }> = [
    { label: 'Područje', value: 'Cela Srbija' },
    {
      label: 'Kurirska služba',
      value: data.courierNamed || 'Paket preuzima kurirska služba u našoj radnji.',
    },
  ]
  if (data.deliveryTimeText) courierRows.push({ label: 'Rok isporuke', value: `Obično ${data.deliveryTimeText}` })
  if (data.orderCutoffText) courierRows.push({ label: 'Do kada poručiti', value: data.orderCutoffText })
  courierRows.push({ label: 'Cena dostave', value: data.deliveryFeeText })
  courierRows.push({ label: 'Plaćanje', value: 'Pouzećem — gotovinom kuriru, kada preuzmete paket' })

  const pickupRows: Array<{ label: string; value: ReactNode }> = [
    { label: 'Adresa', value: data.sellerAddress },
    {
      label: 'Radno vreme',
      value: (
        <>
          {site.hours.weekdays.label}: {site.hours.weekdays.opens}–{site.hours.weekdays.closes}
          <br />
          {site.hours.sunday.label}: {site.hours.sunday.opens}–{site.hours.sunday.closes}
        </>
      ),
    },
    { label: 'Cena', value: 'Besplatno' },
    { label: 'Plaćanje', value: 'U radnji, kada preuzmete porudžbinu' },
  ]

  return (
    <LegalPage
      current={`${SHOP_BASE}/dostava`}
      title="Dostava i preuzimanje"
      intro="Šaljemo na adrese širom Srbije ili porudžbinu spremamo za preuzimanje u našoj radnji u Kragujevcu — kako vam više odgovara."
      data={data}
    >
      <div className="grid gap-4 md:grid-cols-2">
        <MethodCard
          icon={<Truck className="h-5 w-5" aria-hidden="true" />}
          title="Dostava na adresu"
          enabled={data.courierEnabled}
          rows={courierRows}
        />
        <MethodCard
          icon={<Store className="h-5 w-5" aria-hidden="true" />}
          title="Preuzimanje u radnji"
          enabled={data.pickupEnabled}
          rows={pickupRows}
          footer={
            <a
              href={site.maps.directionsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="!inline-flex min-h-[44px] items-center gap-2 rounded-full bg-paper px-4 !text-sm !font-semibold !text-forest-900 !no-underline ring-1 ring-cream-200 transition hover:ring-leaf-300"
            >
              <MapPin className="h-4 w-4 text-leaf-700" aria-hidden="true" />
              Uputstvo za dolazak
            </a>
          }
        />
      </div>

      <h2>Kako teče porudžbina</h2>
      <ol>
        <li>Primamo porudžbinu i, ako je potrebno nešto da proverimo, zovemo vas telefonom.</li>
        <li>U radnji kucamo i pakujemo vaše proizvode.</li>
        <li>
          Paket predajemo kurirskoj službi — ili ga ostavljamo spreman za preuzimanje, a status porudžbine prelazi u
          „Spremna za preuzimanje“.
        </li>
        <li>Kurir vam isporučuje paket i naplaćuje iznos pouzećem, odnosno porudžbinu preuzimate i plaćate u radnji.</li>
      </ol>
      <p>
        Status u svakom trenutku vidite preko ličnog linka za praćenje, koji dobijate odmah posle slanja porudžbine.
        Kurirska služba vas obično kontaktira pre isporuke, zato je važno da broj telefona u porudžbini bude tačan.
      </p>

      <h2>Proizvodi na meru</h2>
      <p>
        Neke proizvode merimo po vašoj porudžbini (cena je navedena po kilogramu). Tačan iznos se utvrđuje posle
        merenja i može malo da se razlikuje od iznosa u porudžbini — konačan iznos vidite na stranici za praćenje.
      </p>

      <h2>Proizvodi samo za preuzimanje u radnji</h2>
      <p>
        Neke proizvode ne šaljemo kurirom, na primer one koji moraju da stoje u frižideru. U prodavnici su označeni
        oznakom „Samo u radnji“; ako ih imate u korpi, porudžbinu možete da preuzmete lično.
      </p>

      {data.minOrder > 0 ? (
        <>
          <h2>Najmanji iznos porudžbine</h2>
          <p>Najmanji iznos porudžbine je {formatRsd(data.minOrder)}.</p>
        </>
      ) : null}

      <h2>Kada paket stigne</h2>
      <p>
        Pri preuzimanju pogledajte da li je paket oštećen. Ako jeste, recite to kuriru i odmah nas pozovite na{' '}
        <a href={`tel:${data.sellerPhoneE164}`}>{data.sellerPhoneDisplay}</a> — dogovorićemo rešenje. Ako pošiljka ne
        bude preuzeta, kurir je vraća u radnju; ako ste se predomislili, javite nam se pre slanja.
      </p>
      <p>
        Pravila o odustanku od kupovine i reklamacijama su na strani{' '}
        <Link href={`${SHOP_BASE}/povrat`}>Povraćaj i reklamacije</Link>.
      </p>
    </LegalPage>
  )
}
