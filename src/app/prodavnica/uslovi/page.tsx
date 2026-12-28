// Uslovi kupovine — šablon koji vlasnik treba da pregleda (po mogućstvu uz pravnika).
// Podaci prodavca i dostave dolaze iz podešavanja prodavnice.
import type { Metadata } from 'next'
import Link from 'next/link'
import { LegalPage } from '@/components/shop/legal/LegalPage'
import { SellerDetails } from '@/components/shop/legal/SellerDetails'
import { loadLegalData } from '@/components/shop/legal/legal-data'
import { SHOP_BASE } from '@/lib/shop/urls'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Uslovi kupovine',
  description:
    'Uslovi kupovine u UNA Online prodavnici: cene, poručivanje, plaćanje pouzećem, dostava širom Srbije, odustanak od kupovine i reklamacije.',
  alternates: { canonical: `${SHOP_BASE}/uslovi` },
}

export default async function TermsPage() {
  const data = await loadLegalData()

  return (
    <LegalPage
      current={`${SHOP_BASE}/uslovi`}
      title="Uslovi kupovine"
      intro="Ovi uslovi važe za kupovinu u UNA Online prodavnici na sajtu prodavnica.unazdravahrana.com. Slanjem porudžbine potvrđujete da ste ih pročitali i da ih prihvatate."
      data={data}
    >
      <h2>1. Prodavac</h2>
      <p>Prodavac i pružalac usluge online prodaje je:</p>
      <SellerDetails data={data} />

      <h2>2. Proizvodi i cene</h2>
      <ul>
        <li>Sve cene su iskazane u dinarima (RSD) i uključuju PDV.</li>
        <li>
          Cena dostave nije uračunata u cenu proizvoda. Vidite je u korpi i u pregledu porudžbine, pre nego što je
          pošaljete.
        </li>
        <li>
          Važi cena prikazana u trenutku slanja porudžbine. Ako se cena promeni dok poručujete, prodavnica vas na to
          upozorava i traži da iznos ponovo potvrdite.
        </li>
        <li>
          Za proizvode koji se prodaju na meru cena je navedena po kilogramu. Tačan iznos se utvrđuje posle merenja i
          može malo da se razlikuje od iznosa u porudžbini. Konačan iznos vidite na stranici za praćenje porudžbine.
        </li>
        <li>
          Fotografije su informativne. Za sastav, alergene, način čuvanja i rok trajanja merodavna je deklaracija na
          pakovanju proizvoda.
        </li>
      </ul>

      <h2>3. Poručivanje</h2>
      <ol>
        <li>Dodajte proizvode u korpu.</li>
        <li>Izaberite način preuzimanja: dostavu na adresu ili preuzimanje u radnji.</li>
        <li>Upišite svoje podatke, pregledajte porudžbinu i pošaljite je dugmetom „Poručite uz obavezu plaćanja“.</li>
      </ol>
      <p>
        Posle slanja dobijate broj porudžbine (na primer UNA-1001) i lični link za praćenje. Sačuvajte taj link, preko
        njega vidite status porudžbine. Ako neki proizvod nije na stanju ili treba nešto da proverimo, pozvaćemo vas na
        broj telefona iz porudžbine.
      </p>
      <p>
        Porudžbinu smatramo prihvaćenom kada je radnja preuzme u rad (status „U pripremi“). Dok je niko nije preuzeo,
        možete sami da je otkažete na strani za praćenje. Posle toga nas pozovite što pre, dok paket nije poslat.
      </p>

      <h2>4. Plaćanje</h2>
      <ul>
        <li>
          <strong>Dostava na adresu:</strong> plaćanje pouzećem, gotovinom kuriru, prilikom preuzimanja pošiljke.
        </li>
        <li>
          <strong>Preuzimanje u radnji:</strong> plaćate u radnji, kada preuzmete porudžbinu.
        </li>
        <li>Plaćanje platnom karticom preko sajta trenutno nije moguće.</li>
        <li>Za svaku porudžbinu dobijate fiskalni račun.</li>
      </ul>

      <h2>5. Isporuka</h2>
      <p>
        Šaljemo na adrese u Republici Srbiji, preko kurirske službe{data.courierNamed ? ` ${data.courierNamed}` : ''}
        {data.deliveryTimeText ? `, a rok isporuke je obično ${data.deliveryTimeText}` : ''}. {data.deliveryFeeText}
      </p>
      <p>
        Proizvodi koje ne šaljemo kurirom (na primer oni koji moraju da stoje u frižideru) mogu samo da se preuzmu
        u radnji. U prodavnici su posebno označeni. Sve o dostavi i preuzimanju pročitajte na strani <Link href={`${SHOP_BASE}/dostava`}>Dostava</Link>.
      </p>

      <h2>6. Odustanak od kupovine</h2>
      <p>
        Kao potrošač imate pravo da odustanete od ugovora zaključenog na daljinu u roku od 14 dana od dana kada vi
        (ili lice koje ste odredili) primite proizvode, bez navođenja razloga.
      </p>
      <ul>
        <li>
          Izjavu o odustanku pošaljite e-mailom ili poštom. Možete da koristite obrazac sa strane{' '}
          <Link href={`${SHOP_BASE}/povrat`}>Povraćaj i reklamacije</Link>.
        </li>
        <li>Proizvode vratite najkasnije 14 dana od dana slanja izjave. Troškove vraćanja snosite vi.</li>
        <li>
          Novac, uključujući troškove standardne dostave ako ste ih platili nama, vraćamo najkasnije 14 dana od prijema
          izjave. Povraćaj možemo da zadržimo dok ne primimo proizvode ili dokaz da su poslati.
        </li>
      </ul>
      <p>U skladu sa Zakonom o zaštiti potrošača, pravo na odustanak nemate kod:</p>
      <ul>
        <li>proizvoda koji su podložni brzom kvarenju ili imaju kratak rok trajanja (na primer rashlađeni proizvodi);</li>
        <li>
          zapečaćenih proizvoda koji se iz zdravstvenih ili higijenskih razloga ne mogu vratiti, ako je pečat otvoren
          posle isporuke.
        </li>
      </ul>

      <h2>7. Saobraznost i reklamacije</h2>
      <p>
        Odgovaramo za saobraznost proizvoda ugovoru. Kod prehrambenih proizvoda merodavan je rok trajanja naveden na
        pakovanju.
      </p>
      <p>
        Reklamaciju možete da izjavite telefonom, e-mailom ili u radnji, uz račun ili broj porudžbine. Prijem
        reklamacije potvrđujemo bez odlaganja, odgovaramo najkasnije u roku od 8 dana, a reklamaciju rešavamo najkasnije
        u roku od 15 dana od dana kada je izjavljena. Detalji su na strani{' '}
        <Link href={`${SHOP_BASE}/povrat`}>Povraćaj i reklamacije</Link>.
      </p>

      <h2>8. Vansudsko rešavanje sporova</h2>
      <p>
        Ako nesporazum ne rešimo dogovorom, možete da pokrenete postupak vansudskog rešavanja potrošačkog spora pred
        nekim od tela sa spiska koji vodi ministarstvo nadležno za trgovinu. Prodavac je dužan da učestvuje u tom
        postupku. Pre toga je potrebno da kod nas izjavite reklamaciju ili prigovor.
      </p>

      <h2>9. Podaci o ličnosti</h2>
      <p>
        Podatke iz porudžbine koristimo samo za obradu i isporuku porudžbine. Više o tome pročitajte u{' '}
        <Link href={`${SHOP_BASE}/privatnost`}>politici privatnosti</Link>.
      </p>

      <h2>10. Izmene uslova</h2>
      <p>
        Uslove možemo povremeno da izmenimo. Za svaku porudžbinu važe uslovi objavljeni u trenutku njenog slanja, uz
        porudžbinu čuvamo i verziju uslova koje ste prihvatili.
      </p>

      <h2>11. Kontakt</h2>
      <p>
        Za sva pitanja o porudžbini pozovite nas na <a href={`tel:${data.sellerPhoneE164}`}>{data.sellerPhoneDisplay}</a>{' '}
        ili pišite na <a href={`mailto:${data.sellerEmail}`}>{data.sellerEmail}</a>.
      </p>
    </LegalPage>
  )
}
