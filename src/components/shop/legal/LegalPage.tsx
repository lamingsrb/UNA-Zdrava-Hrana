// Okvir pravnih strana: naslov, datum poslednje izmene, sadržaj za čitanje (prose-una),
// navigacija između strana i kartica za kontakt. Serverska komponenta.
import Link from 'next/link'
import type { ReactNode } from 'react'
import { Clock, Mail, Phone } from 'lucide-react'
import { formatDate } from '@/lib/shop/format'
import { LEGAL_LINKS } from '@/lib/shop/urls'
import { site } from '@/lib/site'
import type { LegalData } from './legal-data'

const linkBase =
  'flex min-h-[44px] items-center rounded-2xl px-3 font-sans text-sm font-semibold transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-leaf-500/25'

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
  return (
    <div className="container-custom py-8 sm:py-12">
      <header className="max-w-3xl">
        <p className="eyebrow text-xs text-leaf-700">
          <span className="eyebrow-dot" aria-hidden="true" />
          Kupovina u UNA prodavnici
        </p>
        <h1 className="mt-2 text-balance font-display text-3xl font-semibold leading-tight text-forest-900 sm:text-4xl lg:text-5xl">
          {title}
        </h1>
        <p className="mt-3 max-w-2xl font-sans text-base leading-relaxed text-ink/65 sm:text-lg">{intro}</p>
        {data.termsVersion ? (
          <p className="mt-3 font-sans text-sm text-ink/50">
            Poslednja izmena: <time dateTime={data.termsVersion}>{formatDate(data.termsVersion)}</time>
          </p>
        ) : null}
      </header>

      <nav aria-label="Pravne informacije" className="mt-6 lg:hidden">
        <ul className="flex flex-wrap gap-2">
          {LEGAL_LINKS.map((link) => {
            const active = link.href === current
            return (
              <li key={link.href}>
                <Link
                  href={link.href}
                  aria-current={active ? 'page' : undefined}
                  className={`inline-flex min-h-[44px] items-center rounded-full px-4 font-sans text-sm font-semibold ring-1 transition focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-leaf-500/25 ${
                    active ? 'bg-forest-900 text-cream-50 ring-forest-900' : 'bg-paper text-forest-900 ring-cream-200 hover:ring-leaf-300'
                  }`}
                >
                  {link.label}
                </Link>
              </li>
            )
          })}
        </ul>
      </nav>

      <div className="mt-6 grid gap-6 lg:mt-10 lg:grid-cols-[minmax(0,1fr)_18rem] lg:items-start lg:gap-8">
        <article className="min-w-0 rounded-3xl border border-cream-200 bg-paper px-5 py-7 shadow-soft sm:px-10 sm:py-10">
          <div className="prose-una break-words [&>h2:first-child]:mt-0">{children}</div>
        </article>

        <aside className="space-y-4 lg:sticky lg:top-28">
          <nav aria-label="Pravne informacije" className="hidden rounded-3xl border border-cream-200 bg-paper p-3 shadow-soft lg:block">
            <p className="px-3 pb-2 pt-1 font-sans text-xs font-bold uppercase tracking-wider text-ink/45">Informacije</p>
            <ul className="space-y-1">
              {LEGAL_LINKS.map((link) => {
                const active = link.href === current
                return (
                  <li key={link.href}>
                    <Link
                      href={link.href}
                      aria-current={active ? 'page' : undefined}
                      className={`${linkBase} ${active ? 'bg-leaf-50 text-leaf-800' : 'text-ink/70 hover:bg-cream-100 hover:text-forest-900'}`}
                    >
                      {link.label}
                    </Link>
                  </li>
                )
              })}
            </ul>
          </nav>

          <div className="relative overflow-hidden rounded-3xl bg-forest-900 p-5 text-cream-50 shadow-soft">
            <span aria-hidden="true" className="glow-blob -right-16 -top-16 h-40 w-40 bg-leaf-500/30" />
            <p className="relative font-display text-lg font-semibold">Imate pitanje?</p>
            <p className="relative mt-1 font-sans text-sm leading-relaxed text-cream-100/75">
              Pozovite nas ili pišite — rado ćemo pomoći oko porudžbine.
            </p>
            <div className="relative mt-4 space-y-2">
              <a
                href={`tel:${data.sellerPhoneE164}`}
                className="flex min-h-[44px] items-center gap-3 rounded-2xl bg-cream-50/10 px-3 font-sans text-sm font-semibold transition hover:bg-cream-50/15 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-leaf-300/40"
              >
                <Phone className="h-4 w-4 shrink-0 text-leaf-300" aria-hidden="true" />
                {data.sellerPhoneDisplay}
              </a>
              <a
                href={`mailto:${data.sellerEmail}`}
                className="flex min-h-[44px] items-center gap-3 rounded-2xl bg-cream-50/10 px-3 font-sans text-sm font-semibold transition hover:bg-cream-50/15 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-leaf-300/40"
              >
                <Mail className="h-4 w-4 shrink-0 text-leaf-300" aria-hidden="true" />
                <span className="min-w-0 break-all">{data.sellerEmail}</span>
              </a>
            </div>
            <p className="relative mt-4 flex items-start gap-2 font-sans text-xs leading-relaxed text-cream-100/65">
              <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>
                {site.hours.weekdays.label}: {site.hours.weekdays.opens}–{site.hours.weekdays.closes}
                <br />
                {site.hours.sunday.label}: {site.hours.sunday.opens}–{site.hours.sunday.closes}
              </span>
            </p>
          </div>
        </aside>
      </div>
    </div>
  )
}
