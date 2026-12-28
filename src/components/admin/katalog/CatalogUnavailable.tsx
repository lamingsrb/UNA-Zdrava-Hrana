// Poruke umesto sadržaja stranice kataloga (baza ne odgovara, proizvod ne postoji).
// Bez 'use client', renderuje se direktno iz serverskih stranica.
import { ArrowLeft, PackageX, RefreshCw, ServerCrash } from 'lucide-react'
import Link from 'next/link'
import { ADMIN, buttonClasses } from '@/components/admin/ui'

interface NoticeLink {
  href: string
  label: string
}

export interface CatalogNoticeProps {
  kind?: 'error' | 'missing'
  title: string
  description: string
  primary: NoticeLink
  secondary?: NoticeLink
}

export function CatalogNotice({ kind = 'error', title, description, primary, secondary }: CatalogNoticeProps) {
  const failed = kind === 'error'
  const Icon = failed ? ServerCrash : PackageX
  return (
    <section role={failed ? 'alert' : undefined} className={`mx-auto flex max-w-xl flex-col items-center px-6 py-10 text-center sm:px-10 ${ADMIN.card}`}>
      <span className={`grid h-14 w-14 place-items-center rounded-full ${failed ? 'bg-rose-100 text-rose-700' : 'bg-honey-100 text-honey-800'}`}>
        <Icon className="h-7 w-7" strokeWidth={1.8} aria-hidden="true" />
      </span>
      <h2 className={`mt-4 text-xl ${ADMIN.title}`}>{title}</h2>
      <p className={`mt-2 max-w-md text-[15px] leading-relaxed ${ADMIN.muted}`}>{description}</p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <Link href={primary.href} className={buttonClasses('primary')}>
          {failed ? <RefreshCw className="h-4 w-4" aria-hidden="true" /> : <ArrowLeft className="h-4 w-4" aria-hidden="true" />}
          {primary.label}
        </Link>
        {secondary ? (
          <Link href={secondary.href} className={buttonClasses('ghost')}>
            {secondary.label}
          </Link>
        ) : null}
      </div>
    </section>
  )
}

/** Podaci kataloga trenutno ne mogu da se učitaju (navigacija Kontrolne table ostaje dostupna). */
export function CatalogUnavailable({ retryHref }: { retryHref: string }) {
  return (
    <CatalogNotice
      title="Katalog trenutno ne može da se učita"
      description="Baza prodavnice ne odgovara. Ništa nije promenjeno, pokušajte ponovo za minut."
      primary={{ href: retryHref, label: 'Pokušaj ponovo' }}
      secondary={{ href: '/admin', label: 'Pregled' }}
    />
  )
}
