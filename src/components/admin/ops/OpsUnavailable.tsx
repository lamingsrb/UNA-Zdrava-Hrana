// Stanje kada baza prodavnice nije dostupna (serverska komponenta, bez 'use client').
import { RefreshCw, ServerCrash } from 'lucide-react'
import { ADMIN, AdminPageHeader, buttonClasses } from '@/components/admin/ui'

export function OpsUnavailable({ title }: { title: string }) {
  return (
    <>
      <AdminPageHeader title={title} />
      <section role="alert" className={`${ADMIN.card} mx-auto flex max-w-xl flex-col items-center px-6 py-10 text-center`}>
        <span className="grid h-14 w-14 place-items-center rounded-full bg-rose-100 text-rose-700">
          <ServerCrash className="h-7 w-7" strokeWidth={1.8} aria-hidden="true" />
        </span>
        <h2 className={`mt-4 text-xl ${ADMIN.title}`}>Podaci trenutno nisu dostupni</h2>
        <p className={`mt-2 max-w-md text-[15px] leading-relaxed ${ADMIN.muted}`}>Baza prodavnice ne odgovara. Porudžbine nisu izgubljene, pokušajte ponovo za minut.</p>
        <a href="" className={buttonClasses('primary', 'md', 'mt-6')}>
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          Pokušaj ponovo
        </a>
      </section>
    </>
  )
}
