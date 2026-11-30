// Početna strana prodavnice: uvod, kategorije, izdvojeni proizvodi i lista svih proizvoda
// (sortiranje, strane), a sa ?q= rezultati pretrage. Cene i stanje uvek dolaze sa servera.
import type { Metadata } from 'next'
import { ArrowRight, Phone } from 'lucide-react'
import Link from 'next/link'
import { CategoryChips } from '@/components/shop/storefront/CategoryChips'
import { CategoryGrid } from '@/components/shop/storefront/CategoryGrid'
import { DeliveryInfo } from '@/components/shop/storefront/DeliveryInfo'
import { EmptyState } from '@/components/shop/storefront/EmptyState'
import { FeaturedRow } from '@/components/shop/storefront/FeaturedRow'
import {
  EYEBROW_CLASS,
  pageOfLabel,
  productCountLabel,
  shopSocialMetadata,
} from '@/components/shop/storefront/labels'
import {
  cleanSearch,
  firstParam,
  listHref,
  PAGE_SIZE,
  parsePage,
  type SearchParamsInput,
} from '@/components/shop/storefront/list-params'
import { ListPagination } from '@/components/shop/storefront/ListPagination'
import { ProductGrid } from '@/components/shop/storefront/ProductGrid'
import { ShopHero } from '@/components/shop/storefront/ShopHero'
import { SortSelect } from '@/components/shop/storefront/SortSelect'
import { StoreBanner } from '@/components/shop/storefront/StoreBanner'
import { UnavailablePage } from '@/components/shop/storefront/UnavailablePage'
import {
  getCategories,
  getFeaturedProducts,
  getPublicSettings,
  listProducts,
  parseSort,
  PRODUCT_SORTS,
  SORT_LABELS,
} from '@/lib/shop/catalog'
import { isShopConfigured } from '@/lib/shop/db'
import { formatNumber, plural } from '@/lib/shop/format'
import type { ProductListResult, PublicCategory, PublicProduct, PublicSettings } from '@/lib/shop/types'
import { SHOP_BASE } from '@/lib/shop/urls'
import { site } from '@/lib/site'

export const dynamic = 'force-dynamic'

const DESCRIPTION =
  'Poručite online iz prodavnice zdrave hrane UNA u Kragujevcu — organski proizvodi, suplementi, ' +
  'čajevi, superhrana i prirodna kozmetika, uz plaćanje pouzećem.'

const SORT_OPTIONS = PRODUCT_SORTS.map((value) => ({ value, label: SORT_LABELS[value] }))

const buttonBase =
  'inline-flex min-h-[48px] items-center justify-center gap-2 rounded-full px-5 font-sans text-sm font-bold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-leaf-600 focus-visible:ring-offset-2 focus-visible:ring-offset-paper'

interface ShopHomeProps {
  searchParams: SearchParamsInput
}

interface HomeData {
  settings: PublicSettings
  categories: PublicCategory[]
  result: ProductListResult
  featured: PublicProduct[]
}

function readParams(searchParams: SearchParamsInput) {
  return {
    q: cleanSearch(firstParam(searchParams.q)),
    sort: parseSort(firstParam(searchParams.sort)),
    page: parsePage(firstParam(searchParams.strana)),
  }
}

export function generateMetadata({ searchParams }: ShopHomeProps): Metadata {
  const { q, page } = readParams(searchParams)
  if (q) {
    return {
      title: `Pretraga: ${q}`,
      description: DESCRIPTION,
      robots: { index: false, follow: true },
      alternates: { canonical: SHOP_BASE },
    }
  }
  const url = page > 1 ? `${SHOP_BASE}?strana=${page}` : SHOP_BASE
  const title = page > 1 ? `Online prodavnica — strana ${page}` : 'Online prodavnica'
  return {
    title,
    description: DESCRIPTION,
    alternates: { canonical: url },
    ...shopSocialMetadata({ title: `${title} | ${site.name}`, description: DESCRIPTION, url }),
  }
}

export default async function ShopHomePage({ searchParams }: ShopHomeProps) {
  const { q, sort, page } = readParams(searchParams)
  if (!isShopConfigured()) return <UnavailablePage />

  const landing = !q && page === 1
  let data: HomeData
  try {
    const [settings, categories, result, featured] = await Promise.all([
      getPublicSettings(),
      getCategories(),
      listProducts({ q: q || null, sort, page, pageSize: PAGE_SIZE }),
      landing ? getFeaturedProducts(12) : Promise.resolve<PublicProduct[]>([]),
    ])
    data = { settings, categories, result, featured }
  } catch (err) {
    console.error('[prodavnica] početna nije učitana:', err instanceof Error ? err.message : 'nepoznata greška')
    return <UnavailablePage />
  }

  const { settings, categories, result, featured } = data
  const beyondLast = result.total > 0 && result.items.length === 0
  const ListHeading = landing ? 'h2' : 'h1'
  const firstPageHref = listHref(SHOP_BASE, { q, sort })

  return (
    <div className="container-custom py-8 sm:py-12">
      <StoreBanner settings={settings} className="mb-6 sm:mb-8" />

      {landing ? (
        <>
          <ShopHero settings={settings} />

          {categories.length > 0 ? (
            <section id="kategorije" aria-labelledby="kategorije-naslov" className="mt-14 scroll-mt-36 sm:mt-20">
              <p className={EYEBROW_CLASS}>Kategorije</p>
              <h2
                id="kategorije-naslov"
                className="mt-1.5 font-display text-2xl font-semibold text-forest-900 sm:text-3xl"
              >
                Pronađite po kategoriji
              </h2>
              <CategoryGrid categories={categories} className="mt-6 sm:mt-8" />
            </section>
          ) : null}

          {featured.length > 0 ? (
            <div className="mt-14 sm:mt-20">
              <FeaturedRow products={featured} />
            </div>
          ) : null}
        </>
      ) : null}

      <section
        id="svi-proizvodi"
        aria-labelledby="lista-naslov"
        className={`scroll-mt-36 ${landing ? 'mt-14 sm:mt-20' : ''}`}
      >
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
          <div className="min-w-0">
            <p className={EYEBROW_CLASS}>{q ? 'Pretraga' : 'Ponuda'}</p>
            <ListHeading
              id="lista-naslov"
              className="mt-1.5 break-words font-display text-3xl font-semibold text-forest-900 sm:text-4xl"
            >
              {q ? `Rezultati za „${q}”` : 'Svi proizvodi'}
            </ListHeading>
            <p className="mt-2 font-sans text-sm font-semibold text-forest-800/70" data-testid="shop-result-count">
              {productCountLabel(result.total)}
              {result.pageCount > 1 && !beyondLast ? ` · ${pageOfLabel(page, result.pageCount)}` : ''}
            </p>
          </div>
          {result.total > 1 ? (
            <SortSelect basePath={SHOP_BASE} value={sort} options={SORT_OPTIONS} q={q} />
          ) : null}
        </div>

        {result.items.length > 0 ? (
          <>
            <ProductGrid
              products={result.items}
              eagerCount={landing ? 0 : 4}
              label={q ? 'Rezultati pretrage' : 'Svi proizvodi'}
              className="mt-6 sm:mt-8"
            />
            {result.pageCount > 1 ? (
              <ListPagination
                basePath={SHOP_BASE}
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
            <Link href={firstPageHref} className={`${buttonBase} bg-leaf-700 text-cream-50 hover:bg-leaf-800`}>
              Na prvu stranu
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </EmptyState>
        ) : q ? (
          <EmptyState
            icon="search"
            title="Nema proizvoda koji odgovaraju pretrazi"
            message="Proverite kako je reč napisana ili probajte kraći, opštiji pojam. Možete i da pogledate kategorije ili da nas pozovete telefonom."
            testId="shop-search-empty"
            className="mt-8"
          >
            {categories.length > 0 ? (
              <CategoryChips categories={categories} layout="wrap" label="Kategorije proizvoda" />
            ) : null}
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <a
                href={`tel:${site.phones.landline.e164}`}
                className={`${buttonBase} bg-leaf-700 text-cream-50 hover:bg-leaf-800`}
              >
                <Phone className="h-4 w-4" aria-hidden="true" />
                Pozovite {site.phones.landline.display}
              </a>
              <Link
                href={SHOP_BASE}
                className={`${buttonBase} border border-cream-300 bg-paper text-forest-900 hover:bg-cream-100`}
              >
                Svi proizvodi
              </Link>
            </div>
          </EmptyState>
        ) : (
          <EmptyState
            icon="leaf"
            title="Online ponuda je trenutno prazna"
            message={`Svratite ponovo malo kasnije ili nas posetite u radnji, ${site.address.landmarkInline}.`}
            testId="shop-catalog-empty"
            className="mt-8"
          >
            <a
              href={`tel:${site.phones.landline.e164}`}
              className={`${buttonBase} border border-cream-300 bg-paper text-forest-900 hover:bg-cream-100`}
            >
              <Phone className="h-4 w-4" aria-hidden="true" />
              {site.phones.landline.display}
            </a>
          </EmptyState>
        )}
      </section>

      <DeliveryInfo settings={settings} className="mt-16 sm:mt-24" />
    </div>
  )
}
