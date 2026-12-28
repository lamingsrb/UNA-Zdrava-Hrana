// Podaci o prodavcu iz podešavanja. PIB i matični broj upisuje vlasnik u Kontrolnoj tabli; dok ih nema,
// kupac ne vidi prazan red, a Kontrolna tabla podseća da nedostaju.
import type { LegalData } from './legal-data'

export function SellerDetails({ data }: { data: LegalData }) {
  const all: Array<{ label: string; value: string | null; href?: string }> = [
    { label: 'Prodavac', value: data.sellerName },
    { label: 'Adresa radnje', value: data.sellerAddress },
    { label: 'PIB', value: data.sellerPib },
    { label: 'Matični broj', value: data.sellerMb },
    { label: 'Telefon', value: data.sellerPhoneDisplay, href: `tel:${data.sellerPhoneE164}` },
    { label: 'E-mail', value: data.sellerEmail, href: `mailto:${data.sellerEmail}` },
  ]
  const rows = all.filter((row) => row.value)

  return (
    <dl className="mt-5 grid gap-px overflow-hidden rounded-2xl bg-cream-200 font-sans text-sm ring-1 ring-cream-200 sm:grid-cols-2">
      {rows.map((row) => (
        <div key={row.label} className="bg-cream-50 px-4 py-3">
          <dt className="text-xs font-bold uppercase tracking-wider text-ink/45">{row.label}</dt>
          <dd className="mt-1 break-words font-semibold text-forest-900">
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
