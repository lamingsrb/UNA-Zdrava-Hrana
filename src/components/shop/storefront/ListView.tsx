// Zajednički raspored svih lista: pretraga, akcije, ponuda na meru, cela ponuda i kategorije. Telefon:
// naslov, red filtera i mreža. Širok ekran: levo kategorije, desno lista. Serverska komponenta — filteri
// su obični linkovi, pa svaka lista ima svoju adresu.
import { ChevronLeft, X } from 'lucide-react'
import Link from 'next/link'
import type { ReactNode } from 'react'
import { PRODUCT_SORTS, SORT_LABELS, type ListFacets } from '@/lib/shop/catalog'
import { tagLabel } from '@/lib/shop/tags'
import type { ProductListResult, PublicCategory } from '@/lib/shop/types'
import { categoryUrl, SHOP_BASE } from '@/lib/shop/urls'
import { EmptyState } from './EmptyState'
import { productCountLabel } from './labels'
import { listHref, type ListQuery, type ListState } from './list-params'
import { ProductList } from './ProductList'
import { SortSelect } from './SortSelect'

const SORT_OPTIONS = PRODUCT_SORTS.filter((value) => value !== 'novo').map((value) => ({ value, label: SORT_LABELS[value] }))

const chipBase = 'inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-4 font-sans text-sm font-bold transition-colors'
const chipOff = `${chipBase} bg-white text-forest-900 ring-1 ring-forest-900/10 hover:bg-leaf-50`
const chipOn = `${chipBase} bg-forest-900 pr-3 text-white`

export interface ListViewProps {
  title: string
  basePath: string
  state: ListState
  result: ProductListResult
  facets: ListFacets | null
  categories: PublicCategory[]
  category?: PublicCategory | null
  hasOffers: boolean
  /** prazno stanje kad lista nema nijedan artikal */
  empty: ReactNode
  /** kratak opis ispod naslova, samo na širokom ekranu */
  intro?: string | null
  /** sadržaj iznad liste (obaveštenje, putanja) */
  children?: ReactNode
}

export function ListView({ title, basePath, state, result, facets, categories, category, hasOffers, empty, intro, children }: ListViewProps) {
  const query: ListQuery = {
    q: state.q,
    akcije: state.akcije,
    naMeru: state.naMeru,
    oznaka: state.oznaka,
    sort: state.sort,
    sve: basePath === SHOP_BASE,
  }
  const link = (change: ListQuery) => listHref(basePath, { ...query, ...change, strana: 1 })
  const chips: { key: string; label: string; on: boolean; href: string }[] = []
  if (!state.q) {
    if (!category && hasOffers) chips.push({ key: 'akcije', label: 'Akcije', on: state.akcije, href: link({ akcije: !state.akcije }) })
    if (facets && facets.loose > 0 && (!category || facets.loose < category.productCount)) {
      chips.push({ key: 'na-meru', label: 'Na meru', on: state.naMeru, href: link({ naMeru: !state.naMeru }) })
    }
    if (facets) {
      facets.tags.forEach((t) => {
        if (category && t.count >= category.productCount) return
        const on = state.oznaka === t.tag
        chips.push({ key: t.tag, label: tagLabel(t.tag), on, href: link({ oznaka: on ? '' : t.tag }) })
      })
    }
    chips.sort((a, b) => Number(b.on) - Number(a.on))
  }
  const beyondLast = result.total > 0 && result.items.length === 0
  const side = 'flex min-h-[40px] items-center justify-between gap-2 rounded-xl px-3 py-1.5 font-sans text-sm font-semibold leading-snug transition-colors'

  return (
    <div className="container-shop pt-4 lg:grid lg:grid-cols-[232px_minmax(0,1fr)] lg:gap-8 lg:pt-8">
      <aside className="hidden lg:block">
        <nav aria-label="Kategorije" className="sticky top-[92px] max-h-[calc(100vh-108px)] overflow-y-auto pb-6 [scrollbar-width:thin]">
          <ul className="space-y-0.5">
            <li>
              <Link
                href={listHref(SHOP_BASE, { sve: true })}
                prefetch={false}
                aria-current={!category && !state.q && !state.akcije && !state.naMeru && !state.oznaka ? 'page' : undefined}
                className={`${side} text-forest-900 hover:bg-white aria-[current=page]:bg-leaf-100 aria-[current=page]:font-bold`}
              >
                Cela ponuda
              </Link>
            </li>
            {categories.map((c) => (
              <li key={c.slug}>
                <Link
                  href={categoryUrl(c.slug)}
                  prefetch={false}
                  aria-current={category && c.slug === category.slug ? 'page' : undefined}
                  className={`${side} text-forest-900/85 hover:bg-white hover:text-forest-900 aria-[current=page]:bg-leaf-100 aria-[current=page]:font-bold aria-[current=page]:text-forest-900`}
                >
                  {c.name}
                  <span className="shrink-0 text-xs font-semibold tabular-nums text-forest-800/45">{c.productCount}</span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </aside>

      <section aria-labelledby="lista-naslov" id="proizvodi" className="min-w-0">
        {children}
        <div className="flex items-end justify-between gap-4">
          <div className="min-w-0">
            <h1 id="lista-naslov" className="break-words font-display text-2xl font-semibold leading-tight text-forest-900 lg:text-4xl">
              {title}
            </h1>
            <p className="mt-0.5 font-sans text-[13px] font-semibold text-forest-800/60" data-testid="shop-result-count">
              {result.similar ? 'Nema tačno tog naziva. Ovo je najbliže:' : productCountLabel(result.total)}
            </p>
          </div>
          {result.total > 1 && !result.similar ? (
            <SortSelect basePath={basePath} value={state.sort || 'popularno'} options={SORT_OPTIONS} query={query} className={chips.length ? 'hidden lg:block' : ''} />
          ) : null}
        </div>
        {intro ? <p className="mt-2 hidden max-w-2xl whitespace-pre-line font-sans text-[15px] leading-relaxed text-forest-800/75 lg:block">{intro}</p> : null}

        {chips.length ? (
          <div className="shop-rail mt-3 gap-2 py-0.5" role="group" aria-label="Filteri">
            {result.total > 1 ? (
              <SortSelect basePath={basePath} value={state.sort || 'popularno'} options={SORT_OPTIONS} query={query} className="lg:hidden" />
            ) : null}
            {chips.map((chip) => (
              <Link key={chip.key} href={chip.href} prefetch={false} scroll={false} aria-current={chip.on ? 'true' : undefined} className={chip.on ? chipOn : chipOff}>
                {chip.label}
                {chip.on ? (
                  <>
                    <X className="h-4 w-4" aria-hidden="true" />
                    <span className="sr-only"> (ukloni filter)</span>
                  </>
                ) : null}
              </Link>
            ))}
          </div>
        ) : null}

        <div className="mt-4 lg:mt-6">
          {state.page > 1 && !beyondLast ? (
            <Link href={listHref(basePath, { ...query, strana: state.page - 1 })} rel="prev" className={`${chipOff} mb-5`}>
              <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              Prethodni proizvodi
            </Link>
          ) : null}
          {result.items.length ? (
            <ProductList
              key={listHref(basePath, { ...query, strana: state.page })}
              initial={result.items}
              basePath={basePath}
              kategorija={category ? category.slug : null}
              query={query}
              page={state.page}
              pageCount={result.pageCount}
              pageSize={result.pageSize}
              total={result.total}
              label={title}
            />
          ) : beyondLast ? (
            <EmptyState icon="search" title="Ova strana ne postoji" testId="shop-page-empty">
              <Link href={listHref(basePath, query)} className="inline-flex h-12 items-center rounded-full bg-leaf-700 px-6 font-sans text-sm font-bold text-white hover:bg-leaf-800">
                Na početak liste
              </Link>
            </EmptyState>
          ) : (
            empty
          )}
        </div>
      </section>
    </div>
  )
}
