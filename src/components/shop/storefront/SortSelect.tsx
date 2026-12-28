'use client'

// Izbor redosleda liste. Promena vodi na prvu stranu i čuva pretragu i filtere. Bez JavaScript-a radi
// kao obična GET forma.
import { ArrowUpDown } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useTransition } from 'react'
import { Spinner } from '@/components/shop/ui/Spinner'
import { listHref, type ListQuery } from './list-params'

export interface SortOption {
  value: string
  label: string
}

export function SortSelect({ basePath, value, options, query, className = '' }: { basePath: string; value: string; options: SortOption[]; query: ListQuery; className?: string }) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const hidden: [string, string | undefined | false][] = [
    ['akcije', query.akcije && '1'],
    ['na-meru', query.naMeru && '1'],
    ['oznaka', query.oznaka],
    ['q', query.q],
    ['sve', query.sve && '1'],
  ]

  return (
    <form action={basePath} method="get" className={`relative shrink-0 ${className}`}>
      {hidden.map(([name, v]) => (v ? <input key={name} type="hidden" name={name} value={v} /> : null))}
      <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-forest-800/70">
        {pending ? <Spinner className="h-4 w-4" label="Učitavanje" /> : <ArrowUpDown className="h-4 w-4" aria-hidden="true" />}
      </span>
      <select
        name="sort"
        value={value}
        aria-label="Poređaj proizvode"
        aria-busy={pending || undefined}
        data-testid="shop-sort-select"
        onChange={(event) => {
          const sort = event.target.value
          startTransition(() => router.replace(listHref(basePath, { ...query, sort, strana: 1 }), { scroll: false }))
        }}
        className="h-10 appearance-none rounded-full bg-white pl-9 pr-4 font-sans text-sm font-bold text-forest-900 outline-none ring-1 ring-forest-900/10 focus-visible:ring-2 focus-visible:ring-leaf-600"
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <noscript>
        <button type="submit" className="ml-2 h-10 rounded-full bg-leaf-700 px-4 font-sans text-sm font-bold text-white">
          Primeni
        </button>
      </noscript>
    </form>
  )
}
