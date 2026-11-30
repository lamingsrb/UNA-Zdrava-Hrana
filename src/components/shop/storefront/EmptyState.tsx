// Prazno stanje liste (nema rezultata pretrage, prazna kategorija, strana van opsega).
// Bez klijentskog koda — koristi se iz serverskih stranica.
import { Leaf, Search, ShoppingBag } from 'lucide-react'
import type { ReactNode } from 'react'

const ICONS = {
  search: Search,
  leaf: Leaf,
  bag: ShoppingBag,
}

export interface EmptyStateProps {
  icon?: keyof typeof ICONS
  title: string
  message?: ReactNode
  /** dugmad i predlozi ispod poruke */
  children?: ReactNode
  testId?: string
  className?: string
}

export function EmptyState({ icon = 'leaf', title, message, children, testId, className = '' }: EmptyStateProps) {
  const Icon = ICONS[icon]
  return (
    <section
      data-testid={testId}
      className={`relative overflow-hidden rounded-[28px] border border-cream-200 bg-paper px-5 py-10 text-center shadow-soft sm:px-10 sm:py-14 ${className}`}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-1/2 h-48 w-48 -translate-x-1/2 rounded-full bg-leaf-100/70 blur-3xl"
      />
      <div className="relative mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-leaf-50 text-leaf-700 ring-8 ring-leaf-50/60">
        <Icon className="h-7 w-7" aria-hidden="true" />
      </div>
      <h2 className="relative mt-5 font-display text-2xl font-semibold text-forest-900 text-balance sm:text-3xl">{title}</h2>
      {message ? (
        <div className="relative mx-auto mt-3 max-w-xl font-sans text-sm leading-relaxed text-forest-800/80 sm:text-base">
          {message}
        </div>
      ) : null}
      {children ? <div className="relative mx-auto mt-7 max-w-2xl">{children}</div> : null}
    </section>
  )
}
