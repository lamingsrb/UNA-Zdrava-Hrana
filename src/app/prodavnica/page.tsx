// Početna prodavnice (tema sezone, kategorije, police) i, sa parametrima u adresi, lista: pretraga
// (?q=), akcije, ponuda na meru, oznaka ili cela ponuda. Cene i stanje uvek dolaze sa servera.
import type { Metadata } from 'next'
import { ArrowRight, Phone } from 'lucide-react'
import Link from 'next/link'
import { CategoryTiles } from '@/components/shop/storefront/CategoryTiles'
import { EmptyState } from '@/components/shop/storefront/EmptyState'
import { shopSocialMetadata } from '@/components/shop/storefront/labels'
import { listHref, PAGE_SIZE, readListState, type ListState, type SearchParamsInput } from '@/components/shop/storefront/list-params'
import { ListView } from '@/components/shop/storefront/ListView'
import { ProductShelf } from '@/components/shop/storefront/ProductShelf'
import { ShopHero } from '@/components/shop/storefront/ShopHero'
import { StoreBanner } from '@/components/shop/storefront/StoreBanner'
import { TrustStrip } from '@/components/shop/storefront/TrustStrip'
import { UnavailablePage } from '@/components/shop/storefront/UnavailablePage'
import { getCategories, getFacets, getPublicSettings, getShelves, listProducts, parseSort } from '@/lib/shop/catalog'
import { isShopConfigured } from '@/lib/shop/db'
import { formatNumber } from '@/lib/shop/format'
import { storeNotice } from '@/lib/shop/store-status'
import { tagLabel } from '@/lib/shop/tags'
import type { PublicCategory } from '@/lib/shop/types'
import { CATEGORIES_URL, categoryUrl, SHOP_BASE } from '@/lib/shop/urls'
import { site } from '@/lib/site'

export const dynamic = 'force-dynamic'

const RANGE = 'orašasti plodovi i čajevi na meru, med, žitarice, suplementi i sve za kolače.'
const DESCRIPTION = `Poručite online iz prodavnice zdrave hrane UNA u Kragujevcu: ${RANGE} Šaljemo širom Srbije, plaćanje pouzećem.`
const DESCRIPTION_SOON = `Razgledajte ponudu prodavnice zdrave hrane UNA iz Kragujevca: ${RANGE} Online poručivanje uskoro.`

const pill = 'inline-flex h-12 items-center justify-center gap-2 rounded-full px-6 font-sans text-sm font-bold transition-colors'

interface ShopHomeProps {
  searchParams: SearchParamsInput
}

function listTitle(state: ListState): string {
  if (state.q) return `„${state.q}”`
  if (state.akcije) return 'Akcije'
  if (state.naMeru && !state.oznaka) return 'Na meru'
  if (state.oznaka) return tagLabel(state.oznaka)
  return 'Cela ponuda'
}

export async function generateMetadata({ searchParams }: ShopHomeProps): Promise<Metadata> {
  const state = readListState(searchParams)
  // strana „na kratkoj pauzi“ ne sme da zameni prodavnicu u pretraživaču
  const settings = isShopConfigured() ? await getPublicSettings().catch(() => null) : null
  if (!settings) return { title: 'Online prodavnica', description: DESCRIPTION, robots: { index: false, follow: true } }
  const notice = storeNotice(settings)
  const description = notice && notice.reason === 'uskoro' ? DESCRIPTION_SOON : DESCRIPTION
  if (state.q || state.akcije || state.oznaka || state.sort) {
    return {
      title: state.q ? `Pretraga: ${state.q}` : listTitle(state),
      description,
      robots: { index: false, follow: true },
      alternates: { canonical: SHOP_BASE },
    }
  }
  const url = state.list ? listHref(SHOP_BASE, { naMeru: state.naMeru, sve: true, strana: state.page }) : SHOP_BASE
  const title = !state.list ? 'Online prodavnica' : state.page > 1 ? `${listTitle(state)}, strana ${state.page}` : listTitle(state)
  return {
    title,
    description: state.naMeru ? 'Orašasti plodovi, semenke, čajevi, začini i slatkiši na meru, od 100 grama.' : description,
    alternates: { canonical: url },
    ...shopSocialMetadata({ title: `${title} | ${site.name}`, description, url }),
  }
}

const SHELF_TITLES: Record<string, string> = {
  akcije: 'Akcije',
  najtrazenije: 'Najtraženije',
  'na-meru': 'Kupite na meru',
  dorucak: 'Za zdrav doručak',
  'cajevi-i-med': 'Čaj, kafa i med',
  kolaci: 'Za kolače i slavu',
  'bez-secera': 'Bez šećera i glutena',
}

function shelfHref(key: string, categories: PublicCategory[]): string {
  const bySlug = (slug: string) => (categories.some((c) => c.slug === slug) ? categoryUrl(slug) : listHref(SHOP_BASE, { sve: true }))
  switch (key) {
    case 'akcije':
      return listHref(SHOP_BASE, { akcije: true })
    case 'na-meru':
      return listHref(SHOP_BASE, { naMeru: true })
    case 'dorucak':
      return bySlug('brasno-zitarice-testenine')
    case 'cajevi-i-med':
      return bySlug('cajevi-i-kafa')
    case 'kolaci':
      return bySlug('za-torte-i-proslave')
    case 'bez-secera':
      return listHref(SHOP_BASE, { oznaka: 'bez-secera' })
    default:
      return listHref(SHOP_BASE, { sve: true })
  }
}

function logFailure(err: unknown) {
  console.error('[prodavnica] strana nije učitana:', err instanceof Error ? err.message : 'nepoznata greška')
}

async function Landing() {
  let data
  try {
    data = await Promise.all([getPublicSettings(), getCategories(), getShelves(), getFacets(null)])
  } catch (err) {
    logFailure(err)
    return <UnavailablePage />
  }
  const [settings, categories, shelves, facets] = data
  const notice = storeNotice(settings)
  const opening = notice !== null && notice.reason === 'uskoro'
  const total = categories.reduce((sum, c) => sum + c.productCount, 0)
  // vlasnikove akcije idu prve; ostalo redom kojim su police složene
  const ordered = shelves.filter((s) => s.key === 'akcije').concat(shelves.filter((s) => s.key !== 'akcije'))

  return (
    <div className="container-shop pt-3 lg:pt-6">
      <h1 className="sr-only">UNA, online prodavnica zdrave hrane iz Kragujevca</h1>
      <StoreBanner settings={settings} className="mb-3" />
      {categories.length ? (
        <>
          <ShopHero categories={categories} looseCount={facets.loose} opening={opening} />
          <section aria-labelledby="kategorije-naslov" className="mt-5 lg:mt-10">
            <div className="flex items-center justify-between">
              <h2 id="kategorije-naslov" className="font-display text-xl font-semibold text-forest-900 lg:text-[26px]">
                Kategorije
              </h2>
              <Link href={CATEGORIES_URL} className="-mr-2 inline-flex h-11 items-center px-2 font-sans text-sm font-bold text-leaf-700 lg:hidden">
                Sve
                <span className="sr-only"> kategorije</span>
              </Link>
            </div>
            <CategoryTiles categories={categories} variant="rail" className="mt-1 lg:mt-4" />
          </section>
          {ordered.map((shelf, index) => (
            <ProductShelf
              key={shelf.key}
              id={shelf.key}
              title={SHELF_TITLES[shelf.key] || shelf.key}
              products={shelf.items}
              href={shelfHref(shelf.key, categories)}
              scope="grid"
              eagerCount={index === 0 ? 3 : 0}
              className="mt-7 lg:mt-12"
            />
          ))}
          <div className="mt-8 flex justify-center lg:mt-12">
            <Link href={listHref(SHOP_BASE, { sve: true })} className={`${pill} bg-forest-900 text-white hover:bg-forest-800`}>
              Cela ponuda ({formatNumber(total)})
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </>
      ) : (
        <EmptyState
          icon="leaf"
          title="Online ponuda je trenutno prazna"
          message={`Svratite malo kasnije ili nas posetite u radnji, ${site.address.landmarkInline}.`}
          testId="shop-catalog-empty"
        />
      )}
      <TrustStrip settings={settings} title={opening ? 'Kad otvorimo' : undefined} className="mt-8 lg:mt-14" />
    </div>
  )
}

export default async function ShopHomePage({ searchParams }: ShopHomeProps) {
  if (!isShopConfigured()) return <UnavailablePage />
  const state = readListState(searchParams)
  if (!state.list) return <Landing />

  let data
  try {
    data = await Promise.all([
      getPublicSettings(),
      getCategories(),
      listProducts({
        q: state.q || null,
        sort: parseSort(state.sort),
        page: state.page,
        pageSize: PAGE_SIZE,
        offers: state.akcije,
        loose: state.naMeru,
        tag: state.oznaka || null,
      }),
      state.q ? Promise.resolve(null) : getFacets(null),
      listProducts({ offers: true, pageSize: 1 }),
    ])
  } catch (err) {
    logFailure(err)
    return <UnavailablePage />
  }
  const [settings, categories, result, facets, offers] = data

  const empty = state.q ? (
    <EmptyState
      icon="search"
      title={`Nemamo ništa pod „${state.q}”`}
      message="Probajte kraću reč ili nas pozovite. Mnogo toga imamo u radnji i kad nije na sajtu."
      testId="shop-search-empty"
    >
      <div className="flex flex-wrap justify-center gap-3">
        <a href={`tel:${site.phones.landline.e164}`} className={`${pill} bg-leaf-700 text-white hover:bg-leaf-800`}>
          <Phone className="h-4 w-4" aria-hidden="true" />
          {site.phones.landline.display}
        </a>
        <Link href={CATEGORIES_URL} className={`${pill} bg-white text-forest-900 ring-1 ring-forest-900/10 hover:bg-leaf-50`}>
          Kategorije
        </Link>
      </div>
    </EmptyState>
  ) : (
    <EmptyState
      icon="leaf"
      title={state.akcije ? 'Trenutno nema akcija' : 'Nema artikala sa ovim filterima'}
      message={state.akcije ? 'Čim nešto snizimo, pojaviće se ovde.' : 'Uklonite neki filter ili pogledajte celu ponudu.'}
    >
      <Link href={listHref(SHOP_BASE, { sve: true })} className={`${pill} bg-leaf-700 text-white hover:bg-leaf-800`}>
        Cela ponuda
      </Link>
    </EmptyState>
  )

  return (
    <ListView
      title={listTitle(state)}
      basePath={SHOP_BASE}
      state={state}
      result={result}
      facets={facets}
      categories={categories}
      hasOffers={offers.total > 0}
      empty={empty}
    >
      <StoreBanner settings={settings} className="mb-4" />
    </ListView>
  )
}
