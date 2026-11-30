// Stanje kada baza prodavnice nije dostupna (serverska komponenta, bez 'use client').
import Link from 'next/link'
import { AlertCircle, RefreshCw } from 'lucide-react'
import { ADMIN, AdminPageHeader, buttonClasses } from '@/components/admin/ui'

export function OpsUnavailable({ title, description }: { title: string; description?: string }) {
  return (
    <>
      <AdminPageHeader title={title} description={description} />
      <section role="alert" className={`${ADMIN.card} relative overflow-hidden p-6 sm:p-8`}>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-honey-400/10 blur-3xl"
        />
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-start">
          <span className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-honey-400/15 text-honey-200 ring-1 ring-inset ring-honey-400/30">
            <AlertCircle className="h-6 w-6" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className={`${ADMIN.title} text-xl sm:text-2xl`}>Baza prodavnice trenutno nije dostupna</h2>
            <p className={`mt-2 max-w-prose text-sm leading-relaxed ${ADMIN.muted}`}>
              Podaci se sada ne mogu učitati. Osvežite stranicu za minut — ako se poruka ponavlja, proverite da li
              server baze radi.
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              <a href="" className={buttonClasses('primary', 'md')}>
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                Osveži stranicu
              </a>
              <Link href="/admin" className={buttonClasses('secondary', 'md')}>
                Nazad na pregled
              </Link>
            </div>
          </div>
        </div>
      </section>
    </>
  )
}
