// Okvir pravnih strana: naslov, datum poslednje izmene, prelaz između strana, sadržaj za čitanje
// (prose-una) i kontakt. Serverska komponenta.
import Link from 'next/link'
import type { ReactNode } from 'react'
import { Mail, Phone } from 'lucide-react'
import { formatDate } from '@/lib/shop/format'
import { LEGAL_LINKS } from '@/lib/shop/urls'
import type { LegalData } from './legal-data'

export function LegalPage({
  current,
  title,
  intro,
  data,
  children,
}: {
  /** href aktivne strane iz LEGAL_LINKS */
  current: string
  title: string
  intro: ReactNode
  data: LegalData
  children: ReactNode
}) {
  const tab = (href: string, label: string) => (
    <Link
      key={href}
      href={href}
      aria-current={href === current ? 'page' : undefined}
      className={`inline-flex min-h-[44px] shrink-0 items-center whitespace-nowrap rounded-full px-4 font-sans text-[15px] font-bold transition-colors ${
        href === current ? 'bg-leaf-700 text-white' : 'bg-white text-forest-900 ring-1 ring-inset ring-forest-900/10 hover:bg-leaf-50'
      }`}
    >
      {label}
    </Link>
  )
  return (
    <div className="container-shop pb-8 pt-4 lg:pb-16 lg:pt-10">
      <div className="mx-auto max-w-3xl">
        <h1 className="text-balance font-display text-[28px] font-semibold leading-tight text-forest-900 sm:text-4xl">{title}</h1>
        <p className="mt-2 font-sans text-[15px] leading-relaxed text-forest-900/75 sm:text-base">{intro}</p>
        {data.termsVersion ? (
          <p className="mt-1 font-sans text-sm text-forest-900/60">
            Poslednja izmena: <time dateTime={data.termsVersion}>{formatDate(data.termsVersion)}</time>
          </p>
        ) : null}
        <nav aria-label="Pravne informacije" className="shop-rail mt-4 gap-2 py-1">
          {LEGAL_LINKS.map((link) => tab(link.href, link.label))}
        </nav>

        <article className="mt-4 min-w-0 rounded-[24px] bg-white px-4 py-5 ring-1 ring-forest-900/[0.06] sm:px-8 sm:py-8">
          <div className="prose-una break-words !text-[15px] sm:!text-base [&>h2:first-child]:mt-0 [&>h2]:mt-9 [&>h2]:!text-xl sm:[&>h2]:!text-2xl">{children}</div>
        </article>

        <aside aria-label="Kontakt" className="mt-4 grid grid-cols-2 gap-2">
          <a
            href={`tel:${data.sellerPhoneE164}`}
            className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-full bg-leaf-100 px-3 font-sans text-[15px] font-bold text-leaf-900 hover:bg-leaf-200"
          >
            <Phone className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
            {data.sellerPhoneDisplay}
          </a>
          <a
            href={`mailto:${data.sellerEmail}`}
            className="inline-flex min-h-[52px] items-center justify-center gap-2 rounded-full bg-white px-3 font-sans text-[15px] font-bold text-forest-900 ring-1 ring-inset ring-forest-900/15 hover:bg-leaf-50"
          >
            <Mail className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
            Pišite nam
          </a>
        </aside>
      </div>
    </div>
  )
}
