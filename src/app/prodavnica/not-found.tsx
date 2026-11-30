// 404 unutar prodavnice (nepoznat proizvod, kategorija ili adresa): pretraga i povratak u izlog.
import { ArrowRight, Leaf, Search } from 'lucide-react'
import Link from 'next/link'
import { EYEBROW_CLASS } from '@/components/shop/storefront/labels'
import { SEARCH_MAX_LENGTH } from '@/components/shop/storefront/list-params'
import { SHOP_BASE } from '@/lib/shop/urls'

export default function ShopNotFound() {
  return (
    <div className="container-custom py-12 sm:py-20">
      <div
        className="relative mx-auto max-w-2xl overflow-hidden rounded-[32px] border border-cream-200 bg-paper px-5 py-10 text-center shadow-soft sm:px-12 sm:py-14"
        data-testid="shop-not-found"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-gradient-to-br from-leaf-100 via-cream-50 to-honey-100 opacity-90 blur-2xl"
        />
        <div className="relative">
          <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-3xl bg-leaf-50 ring-1 ring-leaf-200">
            <Leaf className="h-8 w-8 text-leaf-700" strokeWidth={1.6} aria-hidden="true" />
          </span>
          <p className={`mt-5 ${EYEBROW_CLASS}`}>Greška 404</p>
          <h1 className="mt-2 font-display text-3xl font-semibold leading-tight text-forest-900 text-balance sm:text-4xl">
            Nismo pronašli ovu stranicu
          </h1>
          <p className="mx-auto mt-3 max-w-md font-sans text-base leading-relaxed text-forest-800/80">
            Proizvod ili kategorija možda više nisu u ponudi, ili je adresa pogrešno upisana.
          </p>

          <form
            action={SHOP_BASE}
            method="get"
            role="search"
            aria-label="Pretraga prodavnice"
            className="relative mx-auto mt-7 flex w-full max-w-md items-center text-left"
          >
            <label htmlFor="pretraga-404" className="sr-only">
              Pretražite prodavnicu
            </label>
            <Search className="pointer-events-none absolute left-4 h-4 w-4 text-forest-800/60" aria-hidden="true" />
            <input
              id="pretraga-404"
              type="search"
              name="q"
              maxLength={SEARCH_MAX_LENGTH}
              placeholder="Šta tražite?"
              enterKeyHint="search"
              autoComplete="off"
              className="h-[52px] w-full rounded-full border border-cream-300 bg-cream-50 pl-11 pr-[5.5rem] font-sans text-base text-forest-900 placeholder:text-forest-800/50 focus:border-leaf-600 focus:outline-none focus:ring-2 focus:ring-leaf-600/25 [&::-webkit-search-cancel-button]:hidden"
            />
            <button
              type="submit"
              className="absolute right-1 inline-flex h-11 items-center rounded-full bg-forest-900 px-4 font-sans text-sm font-bold text-cream-50 transition-colors hover:bg-forest-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-leaf-600 focus-visible:ring-offset-2"
            >
              Traži
            </button>
          </form>

          <Link
            href={SHOP_BASE}
            className="mt-6 inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full bg-leaf-700 px-6 font-sans text-sm font-bold text-cream-50 transition-colors hover:bg-leaf-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-leaf-600 focus-visible:ring-offset-2 focus-visible:ring-offset-paper"
          >
            Nazad u prodavnicu
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </div>
    </div>
  )
}
