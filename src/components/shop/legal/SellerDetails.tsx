// Podaci o prodavcu iz podešavanja. PIB i matični broj upisuje vlasnik u Kontrolnoj tabli —
// dok ih nema, prikazuje se napomena umesto izmišljenog broja.
import type { LegalData } from './legal-data'

const MISSING = 'upisuje se u podešavanjima'

export function SellerDetails({ data }: { data: LegalData }) {
  const rows: Array<{ label: string; value: string; missing?: boolean; href?: string }> = [
    { label: 'Prodavac', value: data.sellerName },
    { label: 'Adresa radnje', value: data.sellerAddress },
    { label: 'PIB', value: data.sellerPib || MISSING, missing: !data.sellerPib },
    { label: 'Matični broj', value: data.sellerMb || MISSING, missing: !data.sellerMb },
    { label: 'Telefon', value: data.sellerPhoneDisplay, href: `tel:${data.sellerPhoneE164}` },
    { label: 'E-mail', value: data.sellerEmail, href: `mailto:${data.sellerEmail}` },
  ]

  return (
    <dl className="mt-5 grid gap-px overflow-hidden rounded-2xl bg-cream-200 font-sans text-sm ring-1 ring-cream-200 sm:grid-cols-2">
      {rows.map((row) => (
        <div key={row.label} className="bg-cream-50 px-4 py-3">
          <dt className="text-xs font-bold uppercase tracking-wider text-ink/45">{row.label}</dt>
          <dd className={`mt-1 break-words ${row.missing ? 'italic text-ink/45' : 'font-semibold text-forest-900'}`}>
            {row.href ? (
              <a href={row.href} className="!font-semibold !text-forest-900 !no-underline hover:!text-leaf-700">
                {row.value}
              </a>
            ) : (
              row.value
            )}
          </dd>
        </div>
      ))}
    </dl>
  )
}
