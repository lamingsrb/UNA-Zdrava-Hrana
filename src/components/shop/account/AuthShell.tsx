// Okvir za prijavu i registraciju: forma levo (na telefonu prva), tamni panel sa prednostima naloga
// desno (na telefonu ispod forme). Bez 'use client' — forme unutra su klijentske komponente.
import type { ReactNode } from 'react'
import { ClipboardList, Clock, Leaf, ShoppingBag } from 'lucide-react'

const BENEFITS = [
  {
    icon: ClipboardList,
    title: 'Podaci se popunjavaju sami',
    text: 'Ime, telefon i adresa za dostavu čekaju vas u kasi — samo proverite i poručite.',
  },
  {
    icon: ShoppingBag,
    title: 'Sve porudžbine na jednom mestu',
    text: 'Pregled svih porudžbina poslatih dok ste prijavljeni, sa iznosima i datumima.',
  },
  {
    icon: Clock,
    title: 'Status uvek pri ruci',
    text: 'Pratite pripremu i dostavu sa bilo kog uređaja, bez traženja linka iz potvrde.',
  },
]

export function AuthShell({
  eyebrow,
  title,
  description,
  children,
}: {
  eyebrow: string
  title: string
  description: ReactNode
  children: ReactNode
}) {
  return (
    <div className="container-custom py-8 sm:py-12 lg:py-16">
      <div className="mx-auto grid max-w-5xl overflow-hidden rounded-[2rem] border border-cream-200 bg-paper shadow-soft lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
        <div className="min-w-0 px-5 py-8 sm:px-10 sm:py-12">
          <p className="eyebrow text-xs text-leaf-700">
            <span className="eyebrow-dot" aria-hidden="true" />
            {eyebrow}
          </p>
          <h1 className="mt-2 text-balance font-display text-3xl font-semibold leading-tight text-forest-900 sm:text-4xl">
            {title}
          </h1>
          <div className="mt-2 font-sans text-base leading-relaxed text-ink/65">{description}</div>
          <div className="mt-7">{children}</div>
        </div>

        <aside
          aria-label="Prednosti naloga"
          className="relative overflow-hidden bg-forest-900 px-5 py-10 text-cream-50 sm:px-10 lg:py-12"
        >
          <span aria-hidden="true" className="glow-blob -right-24 -top-24 h-72 w-72 bg-leaf-500/25" />
          <span aria-hidden="true" className="glow-blob -bottom-28 -left-20 h-64 w-64 bg-honey-400/15" />
          <div className="relative">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-leaf-500/15 text-leaf-200 ring-1 ring-leaf-300/20">
              <Leaf className="h-6 w-6" aria-hidden="true" />
            </span>
            <p className="mt-6 font-display text-2xl font-semibold leading-snug sm:text-3xl">
              Brža kupovina zdrave hrane
            </p>
            <ul className="mt-7 space-y-5">
              {BENEFITS.map((benefit) => {
                const Icon = benefit.icon
                return (
                  <li key={benefit.title} className="flex gap-4">
                    <span className="flex h-10 w-10 flex-none items-center justify-center rounded-xl bg-white/[0.07] text-honey-300 ring-1 ring-white/10">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <p className="font-sans text-base font-semibold text-cream-50">{benefit.title}</p>
                      <p className="mt-1 font-sans text-sm leading-relaxed text-cream-100/70">{benefit.text}</p>
                    </div>
                  </li>
                )
              })}
            </ul>
            <p className="mt-8 border-t border-white/10 pt-6 font-sans text-sm leading-relaxed text-cream-100/70">
              Poručivanje je moguće i bez naloga — nalog vam samo štedi vreme pri sledećoj kupovini.
            </p>
          </div>
        </aside>
      </div>
    </div>
  )
}
