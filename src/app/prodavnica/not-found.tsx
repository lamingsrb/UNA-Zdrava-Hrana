// 404 unutar prodavnice (nepoznat proizvod, kategorija ili adresa): pretraga i povratak u izlog.
import { Search } from 'lucide-react'
import Link from 'next/link'
import { EmptyState } from '@/components/shop/storefront/EmptyState'
import { SEARCH_MAX_LENGTH } from '@/components/shop/storefront/list-params'
import { CATEGORIES_URL, SHOP_BASE } from '@/lib/shop/urls'

export default function ShopNotFound() {
  return (
    <div className="container-shop">
      <EmptyState
        icon="leaf"
        level={1}
        title="Ovoga više nema"
        message="Artikal ili kategorija više nisu u ponudi, ili je adresa pogrešno upisana. Potražite po nazivu."
        testId="shop-not-found"
      >
        <form action={SHOP_BASE} method="get" role="search" aria-label="Pretraga prodavnice" className="relative mx-auto flex w-full max-w-md items-center text-left">
          <label htmlFor="pretraga-404" className="sr-only">
            Pretražite prodavnicu
          </label>
          <Search className="pointer-events-none absolute left-4 h-5 w-5 text-forest-900/55" aria-hidden="true" />
          <input
            id="pretraga-404"
            type="search"
            name="q"
            maxLength={SEARCH_MAX_LENGTH}
            placeholder="Šta tražite?"
            enterKeyHint="search"
            autoComplete="off"
            className="h-[52px] w-full rounded-full bg-white pl-12 pr-24 font-sans text-base font-semibold text-forest-900 ring-1 ring-forest-900/15 placeholder:font-medium placeholder:text-forest-900/45 focus:outline-none focus:ring-2 focus:ring-leaf-600 [&::-webkit-search-cancel-button]:hidden"
          />
          <button type="submit" className="absolute right-1 inline-flex h-11 items-center rounded-full bg-leaf-700 px-5 font-sans text-sm font-bold text-white hover:bg-leaf-800">
            Traži
          </button>
        </form>
        <div className="mt-5 flex justify-center gap-6 font-sans text-[15px] font-bold text-leaf-800">
          <Link href={SHOP_BASE} className="inline-flex min-h-[44px] items-center">
            Početna
          </Link>
          <Link href={CATEGORIES_URL} className="inline-flex min-h-[44px] items-center">
            Sve kategorije
          </Link>
        </div>
      </EmptyState>
    </div>
  )
}
