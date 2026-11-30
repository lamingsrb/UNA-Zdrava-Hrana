// Obrazac za odustanak od ugovora zaključenog na daljinu — tekst za prepisivanje ili štampu.
import type { LegalData } from './legal-data'

const FIELDS = [
  'Proizvodi od kojih odustajem',
  'Broj porudžbine (UNA-…)',
  'Datum kada sam primio/la proizvode',
  'Ime i prezime',
  'Adresa',
  'Broj tekućeg računa za povraćaj novca',
  'Potpis (samo kada se obrazac šalje na papiru)',
  'Datum',
]

export function WithdrawalForm({ data }: { data: LegalData }) {
  return (
    <figure
      aria-label="Obrazac za odustanak od ugovora"
      className="mt-6 rounded-2xl border-2 border-dashed border-cream-300 bg-cream-50 px-5 py-6 font-sans text-sm leading-relaxed text-ink/80 sm:px-7 print:border-solid"
    >
      <p className="!mt-0 font-display text-lg font-semibold text-forest-900">
        Obaveštenje o odustanku od ugovora zaključenog na daljinu
      </p>
      <p className="!mt-3">
        <span className="font-semibold text-ink">Prima:</span> {data.sellerName}, {data.sellerAddress}, e-mail{' '}
        {data.sellerEmail}
      </p>
      <p className="!mt-3">
        Obaveštavam vas da odustajem od ugovora o prodaji sledećih proizvoda, poručenih u UNA Online prodavnici:
      </p>
      <dl className="mt-4 space-y-3">
        {FIELDS.map((label) => (
          <div key={label} className="grid gap-1 sm:grid-cols-[minmax(0,15rem)_1fr] sm:items-end sm:gap-3">
            <dt className="text-xs font-bold uppercase tracking-wider text-ink/50">{label}</dt>
            <dd className="h-7 border-b border-ink/25" aria-hidden="true" />
          </div>
        ))}
      </dl>
    </figure>
  )
}
