// Strana kategorije: zaglavlje u boji kategorije, pretraga unutar kategorije, ostale kategorije,
// sortiranje i lista proizvoda sa stranama. Nepoznata ili ugašena kategorija → 404.
import type { Metadata } from 'next'
import { ArrowRight, Search, X } from 'lucide-react'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { Breadcrumbs } from '@/components/shop/storefront/Breadcrumbs'
import { CategoryChips } from '@/components/shop/storefront/CategoryChips'
import { DeliveryInfo } from '@/components/shop/storefront/DeliveryInfo'
import { EmptyState } from '@/components/shop/storefront/EmptyState'
import {
  EYEBROW_CLASS,
  metaDescription,
  pageOfLabel,
  productCountLabel,
  shopSocialMetadata,
} from '@/components/shop/storefront/labels'
import {
  cleanSearch,
  firstParam,
  isValidSlug,
  listHref,
  PAGE_SIZE,
  parsePage,
  SEARCH_MAX_LENGTH,
  type SearchParamsInput,
} from '@/components/shop/storefront/list-params'
import { ListPagination } from '@/components/shop/storefront/ListPagination'
import { ProductGrid } from '@/components/shop/storefront/ProductGrid'
import { SortSelect } from '@/components/shop/storefront/SortSelect'
import { StoreBanner } from '@/components/shop/storefront/StoreBanner'
import { UnavailablePage } from '@/components/shop/storefront/UnavailablePage'
import { CategoryIcon } from '@/components/shop/ui/CategoryIcon'
import { toneClasses } from '@/components/shop/ui/tones'
import {
  getCategories,
  getCategoryBySlug,
  getPublicSettings,
  listProducts,
  parseSort,
  PRODUCT_SORTS,
  SORT_LABELS,
} from '@/lib/shop/catalog'
import { isShopConfigured } from '@/lib/shop/db'
import { formatNumber, plural } from '@/lib/shop/format'
import type { ProductListResult, PublicCategory, PublicSettings } from '@/lib/shop/types'
import { categoryUrl, searchUrl, SHOP_BASE } from '@/lib/shop/urls'
import { site } from '@/lib/site'

export const dynamic = 'force-dynamic'

const SORT_OPTIONS = PRODUCT_SORTS.map((value) => ({ value, label: SORT_LABELS[value] }))

const buttonBase =
  'inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full px-5 font-sans text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-leaf-600 focus-visible:ring-offset-2 focus-visible:ring-offset-paper'
const primaryLink = `${buttonBase} bg-leaf-700 text-cream-50 hover:bg-leaf-800`
const secondaryLink = `${buttonBase} border border-cream-300 bg-paper text-forest-900 hover:bg-cream-100`

interface CategoryPageProps {
  params: { slug: string }
  searchParams: SearchParamsInput
}

type Loaded =
  | {
      kind: 'ok'
      category: PublicCategory
      settings: PublicSettings
      categories: PublicCategory[]
      result: ProductListResult
    }
  | { kind: 'missing' }
  | { kind: 'error' }

function readParams(searchParams: SearchParamsInput) {
  return {
    q: cleanSearch(firstParam(searchParams.q)),
    sort: parseSort(firstParam(searchParams.sort)),
    page: parsePage(firstParam(searchParams.strana)),
  }
}

async function loadCategoryPage(
  slug: string,
  q: string,
  sort: ReturnType<typeof parseSort>,
  page: number,
): Promise<Loaded> {
  try {
    const category = await getCategoryBySlug(slug)
    if (!category) return { kind: 'missing' }
    const [settings, categories, result] = await Promise.all([
      getPublicSettings(),
      getCategories(),
      listProducts({ q: q || null, kategorija: category.slug, sort, page, pageSize: PAGE_SIZE }),
    ])
    return { kind: 'ok', category, settings, categories, result }
  } catch (err) {
    console.error('[prodavnica] kategorija nije učitana:', err instanceof Error ? err.message : 'nepoznata greška')
    return { kind: 'error' }
  }
}

export async function generateMetadata({ params, searchParams }: CategoryPageProps): Promise<Metadata> {
  const slug = params.slug
  if (!isValidSlug(slug) || !isShopConfigured()) return { title: 'Kategorija' }
  let category: PublicCategory | null = null
  try {
    category = await getCategoryBySlug(slug)
  } catch {
    return { title: 'Kategorija' }
  }
  if (!category) return { title: 'Kategorija nije pronađena', robots: { index: false, follow: true } }

  const { q, page } = readParams(searchParams)
  const base = categoryUrl(category.slug)
  const url = page > 1 && !q ? `${base}?strana=${page}` : base
  const title = page > 1 ? `${category.name} — strana ${page}` : category.name
  const description = metaDescription(
    category.description ||
      `${category.name} u online prodavnici zdrave hrane UNA iz Kragujevca. Poručite online, uz plaćanje pouzećem.`,
  )
  return {
    title,
    description,
    alternates: { canonical: url },
    ...(q ? { robots: { index: false, follow: true } } : {}),
    ...shopSocialMetadata({ title: `${title} | ${site.name}`, description, url }),
  }
}

export default async function CategoryPage({ params, searchParams }: CategoryPageProps) {
  const slug = params.slug
  if (!isValidSlug(slug)) notFound()
  const { q, sort, page } = readParams(searchParams)
  if (!isShopConfigured()) return <UnavailablePage retryHref={categoryUrl(slug)} />

  const loaded = await loadCategoryPage(slug, q, sort, page)
  if (loaded.kind === 'error') return <UnavailablePage retryHref={categoryUrl(slug)} />
  if (loaded.kind === 'missing') notFound()

  const { category, settings, categories, result } = loaded
  const tone = toneClasses(category.tone)
  const base = categoryUrl(category.slug)
  const beyondLast = result.total > 0 && result.items.length === 0
  const clearSearchHref = listHref(base, { sort })

  return (
    <div className="container-custom py-8 sm:py-12">
      <StoreBanner settings={settings} className="mb-6 sm:mb-8" />
      <Breadcrumbs items={[{ label: 'Prodavnica', href: SHOP_BASE }, { label: category.name }]} />

      <header
        className={`relative mt-5 overflow-hidden rounded-[32px] border border-cream-200 ${tone.soft} px-5 py-7 sm:px-10 sm:py-10`}
      >
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-gradient-to-br ${tone.gradient} opacity-90 blur-2xl`}
        />
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center sm:gap-8">
          <span
            className={`flex h-16 w-16 shrink-0 items-center justify-center rounded-3xl bg-paper shadow-soft ring-1 ${tone.ring} sm:h-20 sm:w-20`}
          >
            <CategoryIcon icon={category.icon} className={`h-8 w-8 sm:h-10 sm:w-10 ${tone.icon}`} strokeWidth={1.6} />
          </span>
          <div className="min-w-0">
            <p className={EYEBROW_CLASS}>Kategorija</p>
            <h1 className="mt-1.5 break-words font-display text-3xl font-semibold leading-tight text-forest-900 text-balance sm:text-5xl">
              {category.name}
            </h1>
            {category.description ? (
              <p className="mt-3 max-w-2xl whitespace-pre-line font-sans text-base leading-relaxed text-forest-800/80">
                {category.description}
              </p>
            ) : null}
            <p className="mt-3 font-sans text-sm font-bold text-forest-800/70">
              {productCountLabel(category.productCount)}
            </p>
          </div>
        </div>
      </header>

      <form
        action={base}
        method="get"
        role="search"
        aria-label={`Pretraga u kategoriji ${category.name}`}
        data-testid="shop-category-search"
        className="relative mt-6 flex w-full max-w-xl items-center"
      >
        <label htmlFor="pretraga-kategorije" className="sr-only">
          Pretražite kategoriju {category.name}
        </label>
        <Search className="pointer-events-none absolute left-4 h-4 w-4 text-forest-800/60" aria-hidden="true" />
        <input
          id="pretraga-kategorije"
          type="search"
          name="q"
          defaultValue={q}
          maxLength={SEARCH_MAX_LENGTH}
          placeholder="Traži u ovoj kategoriji…"
          enterKeyHint="search"
          autoComplete="off"
          className="h-[52px] w-full rounded-full border border-cream-300 bg-paper pl-11 pr-[5.5rem] font-sans text-base text-forest-900 placeholder:text-forest-800/50 focus:border-leaf-600 focus:outline-none focus:ring-2 focus:ring-leaf-600/25 [&::-webkit-search-cancel-button]:hidden"
        />
        {sort !== 'popularno' ? <input type="hidden" name="sort" value={sort} /> : null}
        <button
          type="submit"
          className="absolute right-1 inline-flex h-11 items-center rounded-full bg-forest-900 px-4 font-sans text-sm font-bold text-cream-50 transition-colors hover:bg-forest-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-leaf-600 focus-visible:ring-offset-2"
        >
          Traži
        </button>
      </form>

      {categories.length > 1 ? (
        <CategoryChips
          categories={categories}
          activeSlug={category.slug}
          showAll
          label="Ostale kategorije"
          className="mt-6"
        />
      ) : null}

      <section aria-labelledby="lista-naslov" className="mt-8 scroll-mt-36 sm:mt-10" id="proizvodi">
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
          <div className="min-w-0">
            <h2
              id="lista-naslov"
              className="break-words font-display text-2xl font-semibold text-forest-900 sm:text-3xl"
            >
              {q ? `Rezultati za „${q}”` : 'Proizvodi'}
            </h2>
            <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 font-sans text-sm font-semibold text-forest-800/70">
              <span data-testid="shop-result-count">
                {productCountLabel(result.total)}
                {result.pageCount > 1 && !beyondLast ? ` · ${pageOfLabel(page, result.pageCount)}` : ''}
              </span>
              {q ? (
                <Link
                  href={clearSearchHref}
                  className="inline-flex min-h-[44px] items-center gap-1 rounded-full font-bold text-leaf-700 underline-offset-4 hover:underline"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                  Poništi pretragu
                </Link>
              ) : null}
            </p>
          </div>
          {result.total > 1 ? <SortSelect basePath={base} value={sort} options={SORT_OPTIONS} q={q} /> : null}
        </div>

        {result.items.length > 0 ? (
          <>
            <ProductGrid
              products={result.items}
              eagerCount={4}
              label={q ? `Rezultati pretrage u kategoriji ${category.name}` : category.name}
              className="mt-6 sm:mt-8"
            />
            {result.pageCount > 1 ? (
              <ListPagination
                basePath={base}
                query={{ q, sort }}
                page={page}
                pageCount={result.pageCount}
                className="mt-10 sm:mt-12"
              />
            ) : null}
          </>
        ) : beyondLast ? (
          <EmptyState
            icon="search"
            title="Ova strana ne postoji"
            message={`Lista ima ukupno ${formatNumber(result.pageCount)} ${plural(result.pageCount, 'stranu', 'strane', 'strana')}.`}
            testId="shop-page-empty"
            className="mt-8"
          >
            <Link href={listHref(base, { q, sort })} className={primaryLink}>
              Na prvu stranu
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </EmptyState>
        ) : q ? (
          <EmptyState
            icon="search"
            title="U ovoj kategoriji nema takvih proizvoda"
            message="Probajte kraći ili opštiji pojam, ili potražite isto u celoj prodavnici."
            testId="shop-search-empty"
            className="mt-8"
          >
            <div className="flex flex-wrap items-center justify-center gap-3">
              <Link href={searchUrl(q)} className={primaryLink}>
                Traži u celoj prodavnici
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link href={clearSearchHref} className={secondaryLink}>
                Cela kategorija
              </Link>
            </div>
          </EmptyState>
        ) : (
          <EmptyState
            icon="leaf"
            title="U ovoj kategoriji trenutno nema proizvoda"
            message="Pogledajte ostale kategorije ili celu ponudu prodavnice."
            testId="shop-category-empty"
            className="mt-8"
          >
            <Link href={SHOP_BASE} className={primaryLink}>
              Cela ponuda
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </EmptyState>
        )}
      </section>

      <DeliveryInfo settings={settings} className="mt-16 sm:mt-24" />
    </div>
  )
}
