// Strana kategorije: naslov, filteri i lista. Nepoznata ili ugašena kategorija → 404.
import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { EmptyState } from '@/components/shop/storefront/EmptyState'
import { metaDescription, shopSocialMetadata } from '@/components/shop/storefront/labels'
import { isValidSlug, listHref, PAGE_SIZE, readListState, type SearchParamsInput } from '@/components/shop/storefront/list-params'
import { ListView } from '@/components/shop/storefront/ListView'
import { StoreBanner } from '@/components/shop/storefront/StoreBanner'
import { UnavailablePage } from '@/components/shop/storefront/UnavailablePage'
import { getCategories, getCategoryBySlug, getFacets, getPublicSettings, listProducts, parseSort } from '@/lib/shop/catalog'
import { isShopConfigured } from '@/lib/shop/db'
import { opensSoon } from '@/lib/shop/store-status'
import type { PublicCategory } from '@/lib/shop/types'
import { categoryUrl, searchUrl, SHOP_BASE } from '@/lib/shop/urls'
import { site } from '@/lib/site'

export const dynamic = 'force-dynamic'

const pill = 'inline-flex h-12 items-center justify-center gap-2 rounded-full px-6 font-sans text-sm font-bold transition-colors'

interface CategoryPageProps {
  params: { slug: string }
  searchParams: SearchParamsInput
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

  const state = readListState(searchParams)
  const filtered = Boolean(state.q || state.naMeru || state.oznaka || state.akcije || state.sort)
  const base = categoryUrl(category.slug)
  const url = state.page > 1 && !filtered ? `${base}?strana=${state.page}` : base
  const title = state.page > 1 ? `${category.name}, strana ${state.page}` : category.name
  const soon = opensSoon(await getPublicSettings().catch(() => null))
  const description = metaDescription(
    category.description ||
      `${category.name} u online prodavnici zdrave hrane UNA iz Kragujevca. ${soon ? 'Online poručivanje uskoro.' : 'Šaljemo širom Srbije, plaćanje pouzećem.'}`,
  )
  return {
    title,
    description,
    alternates: { canonical: url },
    ...(filtered ? { robots: { index: false, follow: true } } : {}),
    ...shopSocialMetadata({ title: `${title} | ${site.name}`, description, url }),
  }
}

export default async function CategoryPage({ params, searchParams }: CategoryPageProps) {
  const slug = params.slug
  if (!isValidSlug(slug)) notFound()
  if (!isShopConfigured()) return <UnavailablePage retryHref={categoryUrl(slug)} />

  const state = readListState(searchParams)
  let category: PublicCategory | null = null
  let data
  try {
    category = await getCategoryBySlug(slug)
    data = category
      ? await Promise.all([
          getPublicSettings(),
          getCategories(),
          getFacets(category.slug),
          listProducts({
            q: state.q || null,
            kategorija: category.slug,
            sort: parseSort(state.sort),
            page: state.page,
            pageSize: PAGE_SIZE,
            offers: state.akcije,
            loose: state.naMeru,
            tag: state.oznaka || null,
          }),
        ])
      : null
  } catch (err) {
    console.error('[prodavnica] kategorija nije učitana:', err instanceof Error ? err.message : 'nepoznata greška')
    return <UnavailablePage retryHref={categoryUrl(slug)} />
  }
  if (!category || !data) notFound()

  const [settings, categories, facets, result] = data
  const base = categoryUrl(category.slug)
  const filtered = Boolean(state.q || state.naMeru || state.oznaka || state.akcije)

  return (
    <ListView
      title={category.name}
      basePath={base}
      state={state}
      result={result}
      facets={facets}
      categories={categories}
      category={category}
      hasOffers={false}
      intro={category.description}
      empty={
        <EmptyState
          icon={filtered ? 'search' : 'leaf'}
          title={filtered ? 'Nema artikala sa ovim filterima' : 'Ovde trenutno nema artikala'}
          message={filtered ? 'Uklonite filter ili potražite isto u celoj prodavnici.' : 'Pogledajte ostale kategorije ili celu ponudu.'}
          testId={filtered ? 'shop-search-empty' : 'shop-category-empty'}
        >
          <div className="flex flex-wrap justify-center gap-3">
            <Link href={filtered ? base : listHref(SHOP_BASE, { sve: true })} className={`${pill} bg-leaf-700 text-white hover:bg-leaf-800`}>
              {filtered ? 'Cela kategorija' : 'Cela ponuda'}
            </Link>
            {state.q ? (
              <Link href={searchUrl(state.q)} className={`${pill} bg-white text-forest-900 ring-1 ring-forest-900/10 hover:bg-leaf-50`}>
                Traži svuda
              </Link>
            ) : null}
          </div>
        </EmptyState>
      }
    >
      <StoreBanner settings={settings} className="mb-4" />
    </ListView>
  )
}
