// Povraćaj (odustanak od ugovora na daljinu) i reklamacije, sa obrascem za odustanak.
// Šablon prema Zakonu o zaštiti potrošača — vlasnik treba da ga pregleda.
import type { Metadata } from 'next'
import Link from 'next/link'
import { LegalPage } from '@/components/shop/legal/LegalPage'
import { WithdrawalForm } from '@/components/shop/legal/WithdrawalForm'
import { loadLegalData } from '@/components/shop/legal/legal-data'
import { SHOP_BASE } from '@/lib/shop/urls'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Povraćaj i reklamacije',
  description:
    'Kako da odustanete od kupovine u roku od 14 dana, obrazac za odustanak i kako da izjavite reklamaciju u UNA Online prodavnici.',
  alternates: { canonical: `${SHOP_BASE}/povrat` },
}

export default async function ReturnsPage() {
  const data = await loadLegalData()

  return (
    <LegalPage
      current={`${SHOP_BASE}/povrat`}
      title="Povraćaj i reklamacije"
      intro="Ako proizvod niste želeli ili sa njim nešto nije u redu, ovde je opisano kako da ga vratite ili reklamirate."
      data={data}
    >
      <h2>Odustanak od kupovine u roku od 14 dana</h2>
      <p>
        Od kupovine preko sajta možete da odustanete u roku od 14 dana od dana kada ste primili proizvode, bez
        navođenja razloga.
      </p>
      <ol>
        <li>
          U roku od 14 dana pošaljite izjavu o odustanku — e-mailom na{' '}
          <a href={`mailto:${data.sellerEmail}`}>{data.sellerEmail}</a> ili poštom na adresu radnje. Možete da koristite
          obrazac ispod ili da izjavu napišete svojim rečima; dovoljno je da bude jasno da odustajete.
        </li>
        <li>
          Proizvode vratite najkasnije 14 dana od dana slanja izjave — poštom ili kurirom na adresu radnje, ili lično u
          radnji. Troškove vraćanja snosite vi.
        </li>
        <li>
          Odgovarate za umanjenu vrednost proizvoda ako je nastala rukovanjem većim od onog koje je potrebno da se
          utvrde njegova priroda i osobine.
        </li>
        <li>
          Novac, uključujući troškove standardne dostave ako ste ih platili nama, vraćamo najkasnije 14 dana od prijema
          izjave. Pošto se plaća gotovinom, novac vraćamo uplatom na tekući račun koji navedete (ili u radnji, ako vam
          tako više odgovara). Povraćaj možemo da zadržimo dok ne primimo proizvode ili dokaz da su poslati.
        </li>
      </ol>
      <p>Pravo na odustanak, u skladu sa Zakonom o zaštiti potrošača, ne važi za:</p>
      <ul>
        <li>proizvode koji su podložni brzom kvarenju ili imaju kratak rok trajanja (na primer rashlađeni proizvodi);</li>
        <li>
          zapečaćene proizvode koji se iz zdravstvenih ili higijenskih razloga ne mogu vratiti, ako je pečat otvoren
          posle isporuke.
        </li>
      </ul>

      <h2>Obrazac za odustanak</h2>
      <p>Obrazac možete da prepišete, odštampate ili njegov tekst pošaljete e-mailom.</p>
      <WithdrawalForm data={data} />

      <h2>Reklamacije</h2>
      <p>
        Ako ste dobili oštećen ili pogrešan proizvod, ako nešto nedostaje u paketu ili proizvod nije u skladu sa
        porudžbinom, javite nam se što pre — najbolje istog dana — telefonom na{' '}
        <a href={`tel:${data.sellerPhoneE164}`}>{data.sellerPhoneDisplay}</a>, e-mailom ili u radnji. Navedite broj
        porudžbine ili priložite račun; fotografija proizvoda i paketa mnogo pomaže.
      </p>
      <ul>
        <li>Prijem reklamacije potvrđujemo bez odlaganja i saopštavamo vam broj pod kojim je zavedena.</li>
        <li>Odgovor na reklamaciju dajemo najkasnije u roku od 8 dana od dana prijema.</li>
        <li>Reklamaciju rešavamo najkasnije u roku od 15 dana od dana kada je izjavljena.</li>
        <li>
          Ako je reklamacija opravdana, proizvod zamenjujemo, vraćamo novac ili umanjujemo cenu — u skladu sa zakonom i
          u dogovoru sa vama.
        </li>
      </ul>
      <p>Kod prehrambenih proizvoda merodavan je rok trajanja naveden na pakovanju.</p>

      <h2>Vansudsko rešavanje sporova</h2>
      <p>
        Ako nesporazum ne rešimo dogovorom, možete da pokrenete postupak vansudskog rešavanja potrošačkog spora pred
        nekim od tela sa spiska koji vodi ministarstvo nadležno za trgovinu. Prodavac je dužan da učestvuje u tom
        postupku.
      </p>
      <p>
        Ostala pravila kupovine su u <Link href={`${SHOP_BASE}/uslovi`}>uslovima kupovine</Link>.
      </p>
    </LegalPage>
  )
}
