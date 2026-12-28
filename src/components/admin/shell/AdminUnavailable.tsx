// Kontrolna tabla bez baze (nije podešena ili trenutno ne odgovara): poruka umesto greške 500. Bez 'use client'.
import { RefreshCw } from 'lucide-react'
import Link from 'next/link'
import { ADMIN, buttonClasses } from '@/components/admin/ui'
import { LeafMark } from './LeafMark'

export function AdminUnavailable({ retryHref = '/admin' }: { retryHref?: string }) {
  return (
    <div className="flex min-h-[100svh] items-center justify-center px-4 py-10">
      <section className={`w-full max-w-md p-7 text-center sm:p-9 ${ADMIN.card}`} aria-labelledby="admin-unavailable-title">
        <LeafMark className="mx-auto mb-5 h-12 w-12" iconClassName="h-6 w-6" />
        <h1 id="admin-unavailable-title" className="text-2xl font-extrabold tracking-tight text-forest-900">
          Kontrolna tabla trenutno nije dostupna
        </h1>
        <p className={`mt-2 text-[15px] leading-relaxed ${ADMIN.muted}`}>Baza prodavnice ne odgovara. Pokušajte ponovo za minut.</p>
        <Link href={retryHref} className={buttonClasses('primary', 'lg', 'mt-6 w-full')}>
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          Pokušaj ponovo
        </Link>
      </section>
    </div>
  )
}
