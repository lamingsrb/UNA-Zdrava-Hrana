// Numerisana paginacija liste (?strana=) koja čuva ostale parametre (pretraga, sortiranje).
// Na uskim ekranima prikazuje "Strana X od Y" sa prethodnom/sledećom da ne bi bilo vodoravnog skrola.
import { ChevronLeft, ChevronRight } from 'lucide-react'
import Link from 'next/link'
import { listHref, pageWindow, type ListQuery } from './list-params'

export interface ListPaginationProps {
  basePath: string
  query: ListQuery
  page: number
  pageCount: number
  className?: string
}

const ARROW =
  'inline-flex h-11 min-w-[44px] items-center justify-center gap-1 rounded-full px-3 font-sans text-sm font-bold transition-colors'

export function ListPagination({ basePath, query, page, pageCount, className = '' }: ListPaginationProps) {
  if (pageCount <= 1) return null
  const href = (strana: number) => listHref(basePath, { q: query.q, sort: query.sort, strana })
  const items = pageWindow(page, pageCount)

  return (
    <nav aria-label="Stranice sa proizvodima" className={`mt-10 flex items-center justify-center gap-2 ${className}`}>
      {page > 1 ? (
        <Link
          href={href(page - 1)}
          rel="prev"
          className={`${ARROW} bg-paper text-forest-900 ring-1 ring-cream-200 hover:bg-cream-200`}
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          <span className="sr-only sm:not-sr-only">Prethodna</span>
          <span className="sr-only"> strana</span>
        </Link>
      ) : (
        <span aria-hidden="true" className={`${ARROW} cursor-not-allowed bg-cream-100 text-forest-800/30`}>
          <ChevronLeft className="h-4 w-4" />
          <span className="hidden sm:inline">Prethodna</span>
        </span>
      )}

      <p className="px-2 font-sans text-sm font-bold tabular-nums text-forest-900 sm:hidden">
        Strana {page} od {pageCount}
      </p>

      <ol className="hidden items-center gap-1.5 sm:flex">
        {items.map((item, index) =>
          item === null ? (
            <li key={`gap-${index}`} aria-hidden="true" className="px-1 font-sans text-sm font-bold text-forest-800/50">
              …
            </li>
          ) : (
            <li key={item}>
              {item === page ? (
                <span
                  aria-current="page"
                  className="inline-flex h-11 min-w-[44px] items-center justify-center rounded-full bg-leaf-600 px-3 font-sans text-sm font-extrabold tabular-nums text-cream-50 shadow-soft"
                >
                  <span className="sr-only">Strana </span>
                  {item}
                </span>
              ) : (
                <Link
                  href={href(item)}
                  className="inline-flex h-11 min-w-[44px] items-center justify-center rounded-full bg-paper px-3 font-sans text-sm font-bold tabular-nums text-forest-900 ring-1 ring-cream-200 transition-colors hover:bg-cream-200"
                >
                  <span className="sr-only">Strana </span>
                  {item}
                </Link>
              )}
            </li>
          ),
        )}
      </ol>

      {page < pageCount ? (
        <Link
          href={href(page + 1)}
          rel="next"
          className={`${ARROW} bg-paper text-forest-900 ring-1 ring-cream-200 hover:bg-cream-200`}
        >
          <span className="sr-only sm:not-sr-only">Sledeća</span>
          <span className="sr-only"> strana</span>
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      ) : (
        <span aria-hidden="true" className={`${ARROW} cursor-not-allowed bg-cream-100 text-forest-800/30`}>
          <span className="hidden sm:inline">Sledeća</span>
          <ChevronRight className="h-4 w-4" />
        </span>
      )}
    </nav>
  )
}
