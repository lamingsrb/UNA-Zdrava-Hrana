// Druga strana uz otpremnicu: podaci prodavca, pravo na odustanak, reklamacije i obrazac. Kupac ih po
// zakonu dobija na papiru najkasnije uz robu; bez toga rok za odustanak traje godinu dana duže.
import type { ReactNode } from 'react'
import type { LegalData } from '@/components/shop/legal/legal-data'
import { formatDate, orderCodeLabel } from '@/lib/shop/format'
import type { StaffOrderDetail } from '@/lib/shop/types'

const FORM_FIELDS = [
  'Proizvodi od kojih odustajem',
  'Datum prijema proizvoda',
  'Ime i prezime',
  'Adresa',
  'Tekući račun za povraćaj novca',
  'Datum i potpis',
]

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-3" style={{ breakInside: 'avoid' }}>
      <h2 className="text-[15px] font-extrabold print:text-[10.5pt]">{title}</h2>
      <div className="mt-0.5 space-y-1">{children}</div>
    </section>
  )
}

export function RightsSheet({ order, data }: { order: StaffOrderDetail; data: LegalData }) {
  const ids = [data.sellerPib ? `PIB ${data.sellerPib}` : null, data.sellerMb ? `matični broj ${data.sellerMb}` : null].filter(Boolean).join(', ')
  return (
    <article
      aria-label="Uslovi i obrazac za odustanak"
      data-testid="pult-rights-sheet"
      className="mx-auto mt-6 w-full max-w-[190mm] rounded-[24px] bg-white p-6 text-sm leading-relaxed text-ink ring-1 ring-forest-900/[0.07] sm:p-10 print:mt-0 print:max-w-none print:rounded-none print:p-0 print:text-[9.5pt] print:leading-snug print:ring-0"
      style={{ breakBefore: 'page' }}
    >
      <header className="flex items-baseline justify-between gap-6 border-b-2 border-ink pb-2">
        <h1 className="font-display text-xl font-semibold tracking-tight">Vaša prava uz ovu kupovinu</h1>
        <p className="shrink-0 tabular-nums">
          {orderCodeLabel(order.code)}, {formatDate(order.createdAt)}
        </p>
      </header>

      <Part title="Prodavac">
        <p>
          {data.sellerName}, {data.sellerAddress}
          {ids ? `, ${ids}` : ''}. Telefon {data.sellerPhoneDisplay}, e-mail {data.sellerEmail}.
        </p>
        <p>
          Proizvodi, cene, dostava i ukupan iznos su na otpremnici.{' '}
          {order.deliveryMethod === 'kurir' ? 'Plaćate gotovinom kuriru, pri preuzimanju pošiljke.' : 'Plaćate u radnji, pri preuzimanju.'}
        </p>
      </Part>

      <Part title="Odustanak od kupovine">
        <p>
          Od kupovine možete da odustanete u roku od 14 dana od prijema proizvoda, bez navođenja razloga. Izjavu pošaljite e-mailom ili
          poštom, na obrascu ispod ili svojim rečima.
        </p>
        <p>
          Proizvode vratite najkasnije 14 dana od slanja izjave, o svom trošku. Novac, uključujući troškove standardne dostave koje ste
          platili nama, vraćamo najkasnije 14 dana od prijema izjave, a možemo da sačekamo dok ne primimo proizvode ili dokaz da su poslati.
          Odgovarate za umanjenu vrednost ako je proizvod korišćen više nego što je potrebno da se utvrde njegova priroda i osobine.
        </p>
        <p>
          Pravo na odustanak ne važi za proizvode koji su podložni brzom kvarenju ili imaju kratak rok trajanja, ni za zapečaćene proizvode
          koji se iz zdravstvenih ili higijenskih razloga ne vraćaju, ako je pečat otvoren.
        </p>
      </Part>

      <Part title="Reklamacije">
        <p>
          Odgovaramo za saobraznost proizvoda. Reklamaciju izjavite telefonom, e-mailom ili u radnji, uz fiskalni račun ili broj porudžbine.
          Odgovaramo najkasnije za 8 dana, a rešavamo najkasnije za 15 dana od dana izjavljivanja. Ako se ne dogovorimo, možete da pokrenete
          vansudsko rešavanje potrošačkog spora pred telom sa spiska ministarstva nadležnog za trgovinu.
        </p>
      </Part>

      <section className="mt-5 border-2 border-ink/70 px-5 py-4" style={{ breakInside: 'avoid' }}>
        <h2 className="text-[15px] font-extrabold print:text-[10.5pt]">Obrazac za odustanak od ugovora na daljinu</h2>
        <p className="mt-1">
          Prima: {data.sellerName}, {data.sellerAddress}, {data.sellerEmail}
        </p>
        <p className="mt-1">
          Obaveštavam vas da odustajem od ugovora o prodaji sledećih proizvoda iz porudžbine {orderCodeLabel(order.code)}:
        </p>
        <dl className="mt-2">
          {FORM_FIELDS.map((label) => (
            <div key={label} className="flex items-end gap-3 pt-3.5">
              <dt className="w-52 shrink-0 text-ink/75">{label}</dt>
              <dd className="flex-1 border-b border-ink/50" aria-hidden="true" />
            </div>
          ))}
        </dl>
      </section>
      <p className="mt-3 text-ink/70">Uslovi kupovine od {formatDate(data.termsVersion)}, ceo tekst: prodavnica.unazdravahrana.com/prodavnica/uslovi</p>
    </article>
  )
}
