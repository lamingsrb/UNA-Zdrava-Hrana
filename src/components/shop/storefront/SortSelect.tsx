'use client'

// Izbor sortiranja liste. Promena vodi na prvu stranu i čuva pretragu (?q=). Bez JavaScript-a radi
// kao obična GET forma. Opcije stižu sa servera (SORT_LABELS je u serverskom modulu kataloga).
import { ChevronDown } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useTransition, type ChangeEvent } from 'react'
import { Spinner } from '@/components/shop/ui/Spinner'
import { listHref } from './list-params'

export interface SortOption {
  value: string
  label: string
}

export interface SortSelectProps {
  basePath: string
  value: string
  options: SortOption[]
  /** trenutna pretraga koja ostaje posle promene sortiranja */
  q?: string
  offers?: boolean
  className?: string
}

export function SortSelect({ basePath, value, options, q = '', offers = false, className = '' }: SortSelectProps) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const selectId = `sort-${basePath.replace(/[^a-z0-9]+/gi, '-')}`

  const onChange = (event: ChangeEvent<HTMLSelectElement>) => {
    const next = event.target.value
    startTransition(() => {
      router.push(listHref(basePath, { q, sort: next, strana: 1, akcije: offers }), { scroll: false })
    })
  }

  return (
    <form action={basePath} method="get" className={`flex items-center gap-2 ${className}`}>
      {offers ? <input type="hidden" name="akcije" value="1" /> : null}
      {q ? <input type="hidden" name="q" value={q} /> : null}
      <label htmlFor={selectId} className="shrink-0 font-sans text-sm font-semibold text-forest-800/80">
        Poređaj
      </label>
      <div className="relative">
        <select
          id={selectId}
          name="sort"
          value={value}
          onChange={onChange}
          aria-busy={pending || undefined}
          data-testid="shop-sort-select"
          className="h-11 min-w-0 appearance-none rounded-full border border-cream-200 bg-paper py-0 pl-4 pr-10 font-sans text-sm font-bold text-forest-900 shadow-soft outline-none transition-colors hover:border-leaf-300 focus-visible:ring-2 focus-visible:ring-leaf-600"
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-forest-800/70">
          {pending ? <Spinner className="h-4 w-4" label="Učitavanje" /> : <ChevronDown className="h-4 w-4" aria-hidden="true" />}
        </span>
      </div>
      <noscript>
        <button type="submit" className="btn btn-outline-dark h-11 px-4 py-0">
          Primeni
        </button>
      </noscript>
    </form>
  )
}
