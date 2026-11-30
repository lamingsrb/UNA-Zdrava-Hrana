// Politika privatnosti online prodavnice: šta se prikuplja, zašto, koliko dugo i koji se
// kolačići koriste. Mora da odgovara stvarnom ponašanju koda (kolačići, lokalno skladište).
import type { Metadata } from 'next'
import Link from 'next/link'
import { LegalPage } from '@/components/shop/legal/LegalPage'
import { SellerDetails } from '@/components/shop/legal/SellerDetails'
import { loadLegalData } from '@/components/shop/legal/legal-data'
import { SHOP_BASE } from '@/lib/shop/urls'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Privatnost',
  description:
    'Kako UNA Online prodavnica čuva vaše podatke: šta prikupljamo pri poručivanju i otvaranju naloga, zašto, koliko dugo i koja su vaša prava.',
  alternates: { canonical: `${SHOP_BASE}/privatnost` },
}

const STORAGE: Array<{ name: string; kind: string; purpose: string; duration: string }> = [
  {
    name: 'una_kupac',
    kind: 'kolačić',
    purpose: 'Prijava na vaš nalog kupca.',
    duration: '60 dana ili do odjave',
  },
  {
    name: 'una_uredjaj_kupac',
    kind: 'kolačić',
    purpose:
      'Prepoznaje uređaj sa kog ste se već uspešno prijavili, da ga zaštita od pogađanja lozinke ne bi blokirala. Šalje se samo pri prijavi.',
    duration: '180 dana',
  },
  {
    name: 'una_pracenje_…',
    kind: 'kolačić',
    purpose:
      'Otvaranje stranice za praćenje porudžbine poslate bez prijave na nalog, da lični link ne ostane vidljiv u adresi stranice.',
    duration: 'do 180 dana',
  },
  {
    name: 'una-korpa-v1',
    kind: 'lokalno skladište',
    purpose: 'Sadržaj korpe na ovom uređaju (samo artikli i količine).',
    duration: 'dok ne ispraznite korpu',
  },
  {
    name: 'una-kupac-podaci-v1',
    kind: 'lokalno skladište',
    purpose: 'Vaši podaci za brže poručivanje — samo ako uključite „Zapamti moje podatke na ovom uređaju“.',
    duration: 'dok ne isključite tu opciju',
  },
  {
    name: 'una-porudzbina-pokusaj-v1',
    kind: 'skladište sesije',
    purpose: 'Sprečava da ista porudžbina bude poslata dva puta.',
    duration: 'do zatvaranja kartice',
  },
  {
    name: 'una-nacin-v1',
    kind: 'skladište sesije',
    purpose: 'Način preuzimanja koji ste izabrali u korpi (dostava ili preuzimanje u radnji).',
    duration: 'do zatvaranja kartice',
  },
]

export default async function PrivacyPage() {
  const data = await loadLegalData()

  return (
    <LegalPage
      current={`${SHOP_BASE}/privatnost`}
      title="Privatnost"
      intro="Podatke o vama prikupljamo samo koliko je potrebno da primimo, spakujemo i isporučimo porudžbinu. Ne prodajemo ih i ne šaljemo vam reklamne poruke."
      data={data}
    >
      <h2>Ko obrađuje podatke</h2>
      <p>Rukovalac podacima o ličnosti je prodavac:</p>
      <SellerDetails data={data} />

      <h2>Koje podatke prikupljamo</h2>
      <ul>
        <li>
          <strong>Pri poručivanju:</strong> ime i prezime, broj telefona, e-mail (ako ga upišete), adresu, mesto i
          poštanski broj (za dostavu na adresu) i napomenu uz porudžbinu.
        </li>
        <li>
          <strong>Pri otvaranju naloga:</strong> e-mail, ime i prezime, broj telefona i adresu ako ih upišete, i lozinku
          — nju čuvamo samo u obliku kriptografskog otiska, pa je ni mi ne možemo pročitati.
        </li>
        <li>
          <strong>Tehnički podaci:</strong> pseudonimizovan otisak IP adrese (radi zaštite od zloupotrebe i ograničenja
          broja pokušaja) i podaci o prijavi na nalog (vreme i tip pregledača). Sirove IP adrese ne čuvamo.
        </li>
      </ul>

      <h2>Zašto ih koristimo</h2>
      <ul>
        <li>da obradimo i isporučimo porudžbinu i da vas kontaktiramo u vezi sa njom (izvršenje ugovora);</li>
        <li>da vodimo vaš nalog, ako ste ga otvorili;</li>
        <li>da ispunimo zakonske obaveze (računovodstvo, porezi, reklamacije);</li>
        <li>da zaštitimo prodavnicu od zloupotrebe (legitimni interes).</li>
      </ul>
      <p>Podatke ne koristimo za reklamne poruke i ne prodajemo ih.</p>

      <h2>Kome ih dostavljamo</h2>
      <ul>
        <li>
          <strong>Kurirskoj službi</strong> — ime, adresu, broj telefona i iznos za naplatu, samo radi isporuke.
        </li>
        <li>
          <strong>Pružaocima tehničkih usluga</strong> koji po našem nalogu hostuju sajt i bazu podataka i prenose
          saobraćaj do sajta.
        </li>
        <li>
          <strong>Servisu PostHog (SAD)</strong> — samo anonimne podatke o kliku na kontakt ili o slanju obrasca, opisane
          u delu o kolačićima, bez imena, telefona i sadržaja obrasca.
        </li>
        <li>
          <strong>Državnim organima</strong>, samo kada to zakon nalaže.
        </li>
      </ul>

      <h2>Koliko dugo ih čuvamo</h2>
      <ul>
        <li>Podatke o porudžbinama — koliko nalažu propisi o računovodstvu i porezima i dok traju rokovi za reklamacije.</li>
        <li>
          Nalog — dok ga ne ugasite. Na vaš zahtev gasimo nalog; podaci o ranijim porudžbinama ostaju koliko to zakon
          nalaže.
        </li>
        <li>Zapise o pokušajima (zaštita od zloupotrebe) — najviše nekoliko dana.</li>
      </ul>

      <h2>Vaša prava</h2>
      <p>
        U skladu sa Zakonom o zaštiti podataka o ličnosti imate pravo da tražite pristup svojim podacima, njihovu
        ispravku ili brisanje, ograničenje obrade i prenos podataka, kao i da uložite prigovor na obradu. Zahtev pošaljite
        na <a href={`mailto:${data.sellerEmail}`}>{data.sellerEmail}</a> — odgovaramo najkasnije u roku od 30 dana. Imate i
        pravo da podnesete pritužbu Povereniku za informacije od javnog značaja i zaštitu podataka o ličnosti.
      </p>

      <h2>Kolačići i skladište u pregledaču</h2>
      <p>
        Prodavnica koristi samo kolačiće i skladište neophodne za rad korpe, naloga i praćenja porudžbine. Ne koristimo
        reklamne kolačiće.
      </p>
      <ul className="!list-none !pl-0">
        {STORAGE.map((item) => (
          <li key={item.name} className="rounded-2xl border border-cream-200 bg-cream-50 px-4 py-3 font-sans text-sm">
            <span className="flex flex-wrap items-baseline gap-x-2">
              <code className="break-all font-mono text-[13px] font-semibold text-forest-900">{item.name}</code>
              <span className="text-xs text-ink/50">{item.kind}</span>
            </span>
            <span className="mt-1 block text-ink/75">{item.purpose}</span>
            <span className="mt-1 block text-xs text-ink/50">Traje: {item.duration}</span>
          </li>
        ))}
      </ul>
      <p>
        Posećenost sajta merimo alatom Umami, koji radi bez kolačića i ne prati pojedinačne posetioce. Preko servisa
        PostHog brojimo klikove na dugmad za kontakt (poziv, Viber, e-mail, mapa) i slanje obrazaca na sajtu (na primer
        porudžbine ili prijave na nalog). Tada se šalju samo vrsta događaja i adresa stranice na kojoj se desio — bez
        kolačića, bez sadržaja obrasca i bez imena ili telefona. Kao i pri svakom zahtevu na internetu, PostHog pri tome
        vidi IP adresu vašeg uređaja.
      </p>
      <p>
        Pravila kupovine su u <Link href={`${SHOP_BASE}/uslovi`}>uslovima kupovine</Link>.
      </p>
    </LegalPage>
  )
}
