// Kontrolna tabla bez baze (nije podešena ili trenutno ne odgovara): prijatna poruka umesto greške 500.
// Bez 'use client'.
import { RefreshCw } from 'lucide-react'
import Link from 'next/link'
import { ADMIN, buttonClasses } from '@/components/admin/ui'
import { siteHref } from '@/lib/shop/hosting'
import { LeafMark } from './LeafMark'

export function AdminUnavailable({ retryHref = '/admin' }: { retryHref?: string }) {
  return (
    <div className="relative flex min-h-[100svh] items-center justify-center overflow-hidden px-4 py-10">
      <div className="glow-blob -top-24 left-1/2 h-80 w-[36rem] -translate-x-1/2 bg-leaf-500/15" aria-hidden="true" />
      <div className="glow-blob -bottom-32 right-0 h-72 w-72 bg-honey-500/10" aria-hidden="true" />
      <section className={`relative w-full max-w-md p-7 text-center sm:p-9 ${ADMIN.card}`} aria-labelledby="admin-unavailable-title">
        <div className="mb-5 flex justify-center">
          <LeafMark className="h-12 w-12" iconClassName="h-6 w-6" />
        </div>
        <h1 id="admin-unavailable-title" className="font-display text-2xl text-cream-50">
          Kontrolna tabla trenutno nije dostupna
        </h1>
        <p className={`mt-3 text-sm leading-relaxed ${ADMIN.muted}`}>
          Ne možemo da se povežemo sa bazom prodavnice. Pokušajte ponovo za minut — ako se poruka ponavlja, proverite
          podešavanje servera.
        </p>
        <div className="mt-7 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center">
          <Link href={retryHref} className={buttonClasses('primary', 'lg', ADMIN.focus)}>
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Pokušajte ponovo
          </Link>
          <Link href={siteHref('/')} className={buttonClasses('ghost', 'lg', ADMIN.focus)}>
            Nazad na sajt
          </Link>
        </div>
      </section>
    </div>
  )
}
