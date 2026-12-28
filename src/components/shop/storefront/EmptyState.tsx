// Prazno stanje: kratka poruka i jedan ili dva sledeća koraka. Bez klijentskog koda.
import { Leaf, Search, ShoppingBag } from 'lucide-react'
import type { ReactNode } from 'react'

const ICONS = { search: Search, leaf: Leaf, bag: ShoppingBag }

export interface EmptyStateProps {
  icon?: keyof typeof ICONS
  title: string
  message?: ReactNode
  /** dugmad i predlozi ispod poruke */
  children?: ReactNode
  /** 1 kada je ovo jedini naslov strane */
  level?: 1 | 2
  testId?: string
  className?: string
}

export function EmptyState({ icon = 'leaf', title, message, children, level = 2, testId, className = '' }: EmptyStateProps) {
  const Icon = ICONS[icon]
  const Title = level === 1 ? 'h1' : 'h2'
  return (
    <section data-testid={testId} className={`px-4 py-10 text-center lg:py-16 ${className}`}>
      <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-leaf-100 text-leaf-700">
        <Icon className="h-7 w-7" aria-hidden="true" />
      </span>
      <Title className="mt-4 text-balance font-display text-2xl font-semibold text-forest-900">{title}</Title>
      {message ? <div className="mx-auto mt-2 max-w-md font-sans text-[15px] leading-relaxed text-forest-800/75">{message}</div> : null}
      {children ? <div className="mx-auto mt-6 max-w-2xl">{children}</div> : null}
    </section>
  )
}
