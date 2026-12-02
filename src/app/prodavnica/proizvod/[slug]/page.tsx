// Strana proizvoda: velika slika, naziv, brend, cena po jedinici, odlike, stanje, napomena za robu
// iz frižidera, izbor količine i dodavanje u korpu, dostava i plaćanje, opis i slični proizvodi.
// Cena na strani je samo prikaz — korpa i porudžbina uvek dobijaju cenu sa servera.
import type { Metadata } from 'next'
import { Sprout, Store } from 'lucide-react'
import { notFound } from 'next/navigation'
import { Breadcrumbs, type BreadcrumbItem } from '@/components/shop/storefront/Breadcrumbs'
import { DeliveryInfo } from '@/components/shop/storefront/DeliveryInfo'
import { jsonLdString, productJsonLd } from '@/components/shop/storefront/json-ld'
import {
  discountPercent,
  EYEBROW_CLASS,
  metaDescription,
  shopSocialMetadata,
} from '@/components/shop/storefront/labels'
import { isValidSlug } from '@/components/shop/storefront/list-params'
import { getProductSku } from '@/components/shop/storefront/product-sku'
import { ProductGrid } from '@/components/shop/storefront/ProductGrid'
import { ProductPurchase } from '@/components/shop/storefront/ProductPurchase'
import { StoreBanner } from '@/components/shop/storefront/StoreBanner'
import { UnavailablePage } from '@/components/shop/storefront/UnavailablePage'
import { ProductImage } from '@/components/shop/ui/ProductImage'
import { getCartAddOns, getPriceAlternatives, getProductBySlug, getPublicSettings } from '@/lib/shop/catalog'
import { isShopConfigured } from '@/lib/shop/db'
import { formatRsd, unitSuffix } from '@/lib/shop/format'
import { tagLabel } from '@/lib/shop/tags'
import type { PublicProduct, PublicSettings, StockStatus } from '@/lib/shop/types'
import { categoryUrl, productImageUrl, productUrl, SHOP_BASE } from '@/lib/shop/urls'
import { site } from '@/lib/site'

export const dynamic = 'force-dynamic'

const MAX_TAGS = 6

const STOCK: Record<StockStatus, { label: string; dot: string; text: string }> = {
  na_stanju: { label: 'Na stanju', dot: 'bg-leaf-500', text: 'text-leaf-800' },
  malo: { label: 'Još malo na stanju', dot: 'bg-honey-500', text: 'text-honey-800' },
  nema: { label: 'Trenutno nema na stanju', dot: 'bg-red-500', text: 'text-red-700' },
}

interface ProductPageProps {
  params: { slug: string }
}

type Loaded =
  | { kind: 'ok'; product: PublicProduct; settings: PublicSettings }
  | { kind: 'missing' }
  | { kind: 'error' }

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : 'nepoznata greška'
}

async function loadProduct(slug: string): Promise<Loaded> {
  try {
    const [product, settings] = await Promise.all([getProductBySlug(slug), getPublicSettings()])
    if (!product) return { kind: 'missing' }
    return { kind: 'ok', product, settings }
  } catch (err) {
    console.error('[prodavnica] proizvod nije učitan:', errorMessage(err))
    return { kind: 'error' }
  }
}

function fallbackDescription(product: PublicProduct): string {
  const who = product.brand ? `${product.name} (${product.brand})` : product.name
  const where = product.categoryName ? ` iz kategorije ${product.categoryName}` : ''
  return `${who}${where} — poručite online iz prodavnice zdrave hrane UNA u Kragujevcu, uz plaćanje pouzećem.`
}

export async function generateMetadata({ params }: ProductPageProps): Promise<Metadata> {
  const slug = params.slug
  if (!isValidSlug(slug) || !isShopConfigured()) return { title: 'Proizvod' }
  let product: PublicProduct | null = null
  try {
    product = await getProductBySlug(slug)
  } catch {
    return { title: 'Proizvod' }
  }
  if (!product) return { title: 'Proizvod nije pronađen', robots: { index: false, follow: true } }

  const url = productUrl(product.slug)
  const description = metaDescription(product.description || fallbackDescription(product))
  const image = product.imageId ? { url: productImageUrl(product.imageId, 'm'), alt: product.name } : null
  return {
    title: product.name,
    description,
    alternates: { canonical: url },
    ...shopSocialMetadata({ title: `${product.name} | ${site.name}`, description, url, image }),
  }
}

export default async function ProductPage({ params }: ProductPageProps) {
  const slug = params.slug
  if (!isValidSlug(slug)) notFound()
  if (!isShopConfigured()) return <UnavailablePage retryHref={productUrl(slug)} />

  const loaded = await loadProduct(slug)
  if (loaded.kind === 'error') return <UnavailablePage retryHref={productUrl(slug)} />
  if (loaded.kind === 'missing') notFound()

  const { product, settings } = loaded
  const [paired, alternatives, sku] = await Promise.all([
    getCartAddOns([product.id], !product.pickupOnly).catch((): PublicProduct[] => []),
    getPriceAlternatives(product).catch(() => ({ lower: [], higher: [] })),
    getProductSku(product.id).catch((): string | null => null),
  ])

  const discount = discountPercent(product.price, product.compareAtPrice)
  const stock = STOCK[product.stockStatus]
  const tags = product.tags.slice(0, MAX_TAGS)
  const crumbs: BreadcrumbItem[] = [{ label: 'Prodavnica', href: SHOP_BASE }]
  if (product.categorySlug && product.categoryName) {
    crumbs.push({ label: product.categoryName, href: categoryUrl(product.categorySlug) })
  }
  crumbs.push({ label: product.name })

  return (
    <div className="container-custom py-8 sm:py-12">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: jsonLdString(productJsonLd(product, sku)) }}
      />
      <StoreBanner settings={settings} className="mb-6 sm:mb-8" />
      <Breadcrumbs items={crumbs} />

      <div
        className="mt-5 grid gap-8 lg:mt-8 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:gap-12 xl:gap-16"
        data-testid="shop-product"
        data-product-id={product.id}
      >
        <div className="lg:sticky lg:top-40 lg:self-start">
          <div className="relative overflow-hidden rounded-[32px] border border-cream-200 bg-paper shadow-soft">
            <ProductImage
              imageId={product.imageId}
              name={product.name}
              tone={product.categoryTone}
              icon={product.categoryIcon}
              variant="m"
              eager
              className="aspect-[4/3] max-h-[42svh] w-full sm:aspect-square sm:max-h-none"
            />
            {discount !== null || product.pickupOnly ? (
              <div aria-hidden="true" className="pointer-events-none absolute left-4 top-4 flex flex-col items-start gap-2">
                {discount !== null ? (
                  <span className="rounded-full bg-honey-400 px-3 py-1.5 font-sans text-xs font-extrabold text-forest-950 shadow-soft">
                    Akcija −{discount}%
                  </span>
                ) : null}
                {product.pickupOnly ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-paper/95 px-3 py-1.5 font-sans text-xs font-bold text-forest-900 shadow-soft ring-1 ring-cream-200">
                    <Store className="h-3.5 w-3.5" />
                    Samo u radnji
                  </span>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>

        <div className="min-w-0">
          {product.brand ? <p className={EYEBROW_CLASS}>{product.brand}</p> : null}
          <h1 className="mt-1.5 break-words font-display text-3xl font-semibold leading-tight text-forest-900 text-balance sm:text-4xl xl:text-[2.75rem]">
            {product.name}
          </h1>

          {tags.length > 0 ? (
            <ul aria-label="Odlike" className="mt-4 flex flex-wrap gap-2">
              {tags.map((tag) => (
                <li
                  key={tag}
                  className="inline-flex items-center gap-1.5 rounded-full bg-leaf-50 px-3 py-1.5 font-sans text-xs font-bold text-leaf-800 ring-1 ring-leaf-200"
                >
                  <Sprout className="h-3.5 w-3.5" aria-hidden="true" />
                  {tagLabel(tag)}
                </li>
              ))}
            </ul>
          ) : null}

          <div className="mt-6 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <p className="font-display text-[2rem] font-semibold leading-none text-forest-900 sm:text-4xl">
              <span data-testid="shop-product-price">{formatRsd(product.price)}</span>
              <span className="ml-1.5 font-sans text-base font-semibold text-forest-800/70">
                {unitSuffix(product.unit)}
              </span>
            </p>
            {discount !== null && product.compareAtPrice !== null ? (
              <del className="font-sans text-base font-semibold text-forest-800/55">
                <span className="sr-only">Redovna cena: </span>
                {formatRsd(product.compareAtPrice)}
              </del>
            ) : null}
          </div>

          <p
            className={`mt-4 inline-flex items-center gap-2 font-sans text-sm font-bold ${stock.text}`}
            data-testid="shop-product-stock"
          >
            <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${stock.dot}`} aria-hidden="true" />
            {stock.label}
          </p>

          {product.pickupOnly ? (
            <div
              className="mt-5 flex gap-3 rounded-3xl border border-honey-200 bg-honey-50 p-4 sm:p-5"
              data-testid="shop-pickup-only"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-paper ring-1 ring-honey-200">
                <Store className="h-5 w-5 text-honey-700" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="font-sans text-sm font-bold text-forest-900">Samo lično preuzimanje</p>
                <p className="mt-1 font-sans text-sm leading-relaxed text-forest-800/80">
                  Ovaj proizvod ne šaljemo kurirom, pa može samo da se preuzme u radnji.
                </p>
              </div>
            </div>
          ) : null}

          <div className="mt-6">
            <ProductPurchase product={product} />
          </div>

          <DeliveryInfo settings={settings} variant="compact" className="mt-6" />

          {product.description ? (
            <section aria-labelledby="opis-naslov" className="mt-8 border-t border-cream-200 pt-8">
              <h2 id="opis-naslov" className="font-display text-xl font-semibold text-forest-900 sm:text-2xl">
                Opis
              </h2>
              <p className="mt-3 whitespace-pre-line break-words font-sans text-base leading-relaxed text-forest-800/85">
                {product.description}
              </p>
            </section>
          ) : null}
        </div>
      </div>

      {paired.length ? (
        <section aria-labelledby="dopune" className="mt-10 rounded-3xl border border-leaf-200 bg-leaf-50/70 p-4 sm:mt-16 sm:p-6">
          <h2 id="dopune" className="font-display text-2xl font-semibold text-forest-900">Dobro ide uz ovaj proizvod</h2>
          <ProductGrid products={paired} scope="related" eagerCount={0} label="Dopunski proizvodi" className="mt-4" />
        </section>
      ) : null}

      {alternatives.lower.length || alternatives.higher.length ? (
        <div className="mt-9 grid gap-7 lg:grid-cols-2">
          {([
            ['Niza', 'Povoljniji izbor', alternatives.lower],
            ['Visa', 'Viši cenovni rang', alternatives.higher],
          ] as const).map(([id, title, products]) => products.length ? (
            <section key={id} aria-labelledby={id}>
              <h2 id={id} className="font-display text-xl font-semibold text-forest-900 sm:text-2xl">{title}</h2>
              <ProductGrid products={products} scope="related" eagerCount={0} label={title} className="mt-4 !grid-cols-2" />
            </section>
          ) : null)}
        </div>
      ) : null}
    </div>
  )
}
