'use client'
// Neočekivana greška na stranici Kontrolne table: navigacija ostaje, a stranica nudi novi pokušaj.
import { AlertTriangle, RefreshCw } from 'lucide-react'
import Link from 'next/link'
import { ADMIN, buttonClasses } from '@/components/admin/ui'

export default function AdminTablaError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="flex min-h-[60vh] items-center justify-center py-10">
      <section role="alert" className={`relative w-full max-w-lg overflow-hidden p-7 text-center sm:p-9 ${ADMIN.card}`}>
        <div className="pointer-events-none absolute -top-20 left-1/2 h-48 w-80 -translate-x-1/2 rounded-full bg-rose-400/10 blur-3xl" aria-hidden="true" />
        <span className="relative mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-rose-400/15 text-rose-200 ring-1 ring-inset ring-rose-400/30">
          <AlertTriangle className="h-6 w-6" aria-hidden="true" />
        </span>
        <h1 className="relative mt-5 font-display text-2xl text-cream-50">Stranica trenutno ne može da se prikaže</h1>
        <p className={`relative mt-3 text-sm leading-relaxed ${ADMIN.muted}`}>
          Došlo je do greške pri učitavanju. Vaši podaci nisu promenjeni — pokušajte ponovo, a ako se poruka ponavlja,
          vratite se na Pregled.
        </p>
        <div className="relative mt-7 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center">
          <button type="button" onClick={() => reset()} className={buttonClasses('primary', 'lg', ADMIN.focus)}>
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Pokušajte ponovo
          </button>
          <Link href="/admin" className={buttonClasses('ghost', 'lg', ADMIN.focus)}>
            Nazad na Pregled
          </Link>
        </div>
      </section>
    </div>
  )
}
