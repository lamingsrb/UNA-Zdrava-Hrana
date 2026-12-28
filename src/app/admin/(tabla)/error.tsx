'use client'
// Neočekivana greška na stranici Kontrolne table: navigacija ostaje, a stranica nudi novi pokušaj.
import { AlertTriangle, RefreshCw } from 'lucide-react'
import Link from 'next/link'
import { ADMIN, buttonClasses } from '@/components/admin/ui'

export default function AdminTablaError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <section role="alert" className={`mx-auto mt-[12vh] flex max-w-lg flex-col items-center p-7 text-center sm:p-9 ${ADMIN.card}`}>
      <span className="grid h-14 w-14 place-items-center rounded-full bg-rose-100 text-rose-700">
        <AlertTriangle className="h-7 w-7" aria-hidden="true" />
      </span>
      <h1 className="mt-4 text-2xl font-extrabold tracking-tight text-forest-900">Stranica se nije otvorila</h1>
      <p className={`mt-2 text-[15px] leading-relaxed ${ADMIN.muted}`}>Vaši podaci nisu promenjeni.</p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <button type="button" onClick={() => reset()} className={buttonClasses('primary')}>
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          Pokušaj ponovo
        </button>
        <Link href="/admin" className={buttonClasses('ghost')}>
          Pregled
        </Link>
      </div>
    </section>
  )
}
