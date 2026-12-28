'use client'

// Lista artikala sa dugmetom „Prikaži još". Učitane strane se pamte u ovom tabu, pa povratak sa strane
// artikla vraća kupca tačno gde je stao. Bez JavaScript-a (i za pretraživače) isto dugme je običan link
// na sledeću stranu.
import { ChevronDown } from 'lucide-react'
import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { useToast } from '@/components/admin/ui'
import { Spinner } from '@/components/shop/ui/Spinner'
import { apiGet, errorMessage } from '@/lib/shop/api-client'
import { formatNumber } from '@/lib/shop/format'
import type { ProductListResult, PublicProduct } from '@/lib/shop/types'
import { GRID_CLASS } from './grid-class'
import { listHref, type ListQuery } from './list-params'
import { ProductCard } from './ProductCard'

const KEEP_MS = 15 * 60 * 1000
const memory: Record<string, { items: PublicProduct[]; page: number; at: number }> = {}

export interface ProductListProps {
  initial: PublicProduct[]
  basePath: string
  kategorija?: string | null
  query: ListQuery
  page: number
  pageCount: number
  pageSize: number
  total: number
  label: string
}

export function ProductList({ initial, basePath, kategorija, query, page, pageCount, pageSize, total, label }: ProductListProps) {
  const toast = useToast()
  const key = listHref(basePath, { ...query, strana: page })
  const [state, setState] = useState(() => {
    const kept = memory[key]
    return kept && Date.now() - kept.at < KEEP_MS && kept.items.length > initial.length ? kept : { items: initial, page, at: 0 }
  })
  const [loading, setLoading] = useState(false)
  const list = useRef<HTMLUListElement>(null)
  const focusFrom = useRef<number | null>(null)

  // tastatura i čitač ekrana nastavljaju od prvog novog artikla
  useEffect(() => {
    if (focusFrom.current === null || !list.current) return
    const item = list.current.children[focusFrom.current]
    focusFrom.current = null
    const link = item ? item.querySelector<HTMLElement>('h3 a') : null
    if (link) link.focus({ preventScroll: true })
  }, [state.items.length])

  const nextPage = state.page + 1
  const hasMore = state.page < pageCount
  const shown = (page - 1) * pageSize + state.items.length

  const loadMore = async (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey) return
    event.preventDefault()
    if (loading) return
    setLoading(true)
    const params = new URLSearchParams(listHref('', { ...query, strana: nextPage }).slice(1))
    params.set('velicina', String(pageSize))
    if (kategorija) params.set('kategorija', kategorija)
    try {
      const result = await apiGet<ProductListResult>(`/api/prodavnica/proizvodi?${params.toString()}`)
      const known: Record<number, true> = {}
      state.items.forEach((p) => (known[p.id] = true))
      const next = { items: state.items.concat(result.items.filter((p) => !known[p.id])), page: nextPage, at: Date.now() }
      memory[key] = next
      if (event.detail === 0) focusFrom.current = state.items.length
      setState(next)
    } catch (err) {
      toast.error('Nismo uspeli da učitamo još proizvoda', errorMessage(err, 'Pokušajte ponovo.'))
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
      <ul ref={list} aria-label={label} className={GRID_CLASS.side}>
        {state.items.map((product, index) => (
          <li key={product.id} className="min-w-0">
            <ProductCard product={product} eager={index < 6} />
          </li>
        ))}
      </ul>
      {hasMore ? (
        <div className="mt-8 flex flex-col items-center gap-2.5">
          <a
            href={listHref(basePath, { ...query, strana: nextPage })}
            rel="next"
            onClick={loadMore}
            aria-busy={loading || undefined}
            data-testid="shop-load-more"
            className="inline-flex h-12 min-w-[220px] items-center justify-center gap-2 rounded-full bg-white px-6 font-sans text-sm font-bold text-forest-900 ring-1 ring-forest-900/10 transition-colors hover:bg-leaf-50"
          >
            {loading ? <Spinner className="h-4 w-4" label="Učitavanje" /> : <ChevronDown className="h-4 w-4 text-leaf-700" aria-hidden="true" />}
            Prikaži još
          </a>
          <p className="font-sans text-xs font-semibold tabular-nums text-forest-800/60">
            {formatNumber(shown)} od {formatNumber(total)}
          </p>
        </div>
      ) : null}
    </>
  )
}
