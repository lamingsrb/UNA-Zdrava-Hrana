// Poruke umesto sadržaja stranice kataloga (baza ne odgovara, proizvod ne postoji).
// Bez 'use client' — renderuje se direktno iz serverskih stranica.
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
  const Icon = kind === 'error' ? ServerCrash : PackageX
  return (
    <section
      role={kind === 'error' ? 'alert' : undefined}
      className={`relative mx-auto flex max-w-xl flex-col items-center overflow-hidden px-6 py-10 text-center sm:px-10 sm:py-14 ${ADMIN.card}`}
    >
      <div
        className={`pointer-events-none absolute -top-24 left-1/2 h-48 w-80 -translate-x-1/2 rounded-full blur-3xl ${
          kind === 'error' ? 'bg-rose-400/10' : 'bg-honey-400/10'
        }`}
        aria-hidden="true"
      />
      <span
        className={`relative grid h-14 w-14 place-items-center rounded-2xl ring-1 ring-inset ${
          kind === 'error' ? 'bg-rose-400/15 text-rose-200 ring-rose-400/30' : 'bg-honey-400/15 text-honey-200 ring-honey-400/30'
        }`}
      >
        <Icon className="h-7 w-7" strokeWidth={1.8} aria-hidden="true" />
      </span>
      <h2 className={`relative mt-5 text-2xl ${ADMIN.title}`}>{title}</h2>
      <p className={`relative mt-3 max-w-md text-sm leading-relaxed ${ADMIN.muted}`}>{description}</p>
      <div className="relative mt-7 flex w-full flex-col items-stretch justify-center gap-3 sm:w-auto sm:flex-row sm:items-center">
        <Link href={primary.href} className={buttonClasses('primary', 'lg', ADMIN.focus)}>
          {kind === 'error' ? <RefreshCw className="h-4 w-4" aria-hidden="true" /> : <ArrowLeft className="h-4 w-4" aria-hidden="true" />}
          {primary.label}
        </Link>
        {secondary ? (
          <Link href={secondary.href} className={buttonClasses('ghost', 'lg', ADMIN.focus)}>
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
      kind="error"
      title="Katalog trenutno ne može da se učita"
      description="Baza prodavnice ne odgovara. Ništa nije promenjeno — pokušajte ponovo za minut, a ako se poruka ponavlja, proverite rad servera."
      primary={{ href: retryHref, label: 'Pokušajte ponovo' }}
      secondary={{ href: '/admin', label: 'Nazad na Pregled' }}
    />
  )
}
