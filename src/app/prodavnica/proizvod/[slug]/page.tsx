// Strana proizvoda: slika, naziv, cena po jedinici, stanje, kupovina, sastav i dostava, pa preporuke.
// Cena na strani je samo prikaz; korpa i porudžbina uvek dobijaju cenu sa servera.
import type { Metadata } from 'next'
import { Store } from 'lucide-react'
import Link from 'next/link'
import { notFound, permanentRedirect } from 'next/navigation'
import { Breadcrumbs, type BreadcrumbItem } from '@/components/shop/storefront/Breadcrumbs'
import { breadcrumbJsonLd, jsonLdString, productJsonLd } from '@/components/shop/storefront/json-ld'
import { basePriceLabel, discountPercent, metaDescription, shopSocialMetadata } from '@/components/shop/storefront/labels'
import { isValidSlug } from '@/components/shop/storefront/list-params'
import { NotifyWhenBack } from '@/components/shop/storefront/NotifyWhenBack'
import { getProductSku } from '@/components/shop/storefront/product-sku'
import { ProductFacts } from '@/components/shop/storefront/ProductFacts'
import { ProductPurchase } from '@/components/shop/storefront/ProductPurchase'
import { ProductShelf } from '@/components/shop/storefront/ProductShelf'
import { StoreBanner } from '@/components/shop/storefront/StoreBanner'
import { UnavailablePage } from '@/components/shop/storefront/UnavailablePage'
import { ProductImage } from '@/components/shop/ui/ProductImage'
import { findMovedSlug, getCartAddOns, getPriceAlternatives, getProductBySlug, getPublicSettings } from '@/lib/shop/catalog'
import { isShopConfigured } from '@/lib/shop/db'
import { formatDate, formatRsd, keepUnits } from '@/lib/shop/format'
import { opensSoon } from '@/lib/shop/store-status'
import { tagLabel } from '@/lib/shop/tags'
import type { ProductDetail, PublicProduct, PublicSettings, StockStatus } from '@/lib/shop/types'
import { categoryUrl, productImageUrl, productUrl, SHOP_BASE } from '@/lib/shop/urls'
import { site } from '@/lib/site'

export const dynamic = 'force-dynamic'

const STOCK: Record<StockStatus, { label: string; dot: string; text: string }> = {
  na_stanju: { label: 'Na stanju', dot: 'bg-leaf-500', text: 'text-leaf-800' },
  malo: { label: 'Još malo na stanju', dot: 'bg-honey-500', text: 'text-honey-800' },
  nema: { label: 'Trenutno nema', dot: 'bg-rose-500', text: 'text-rose-700' },
}

interface ProductPageProps {
  params: { slug: string }
}

type Loaded =
  | { kind: 'ok'; product: ProductDetail; settings: PublicSettings }
  | { kind: 'missing'; movedTo: string | null }
  | { kind: 'error' }

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : 'nepoznata greška'
}

async function loadProduct(slug: string): Promise<Loaded> {
  try {
    const [product, settings] = await Promise.all([getProductBySlug(slug), getPublicSettings()])
    if (!product) return { kind: 'missing', movedTo: await findMovedSlug(slug) }
    return { kind: 'ok', product, settings }
  } catch (err) {
    console.error('[prodavnica] proizvod nije učitan:', errorMessage(err))
    return { kind: 'error' }
  }
}

function fallbackDescription(product: PublicProduct, soon: boolean): string {
  const who = product.brand ? `${product.name} (${product.brand})` : product.name
  const where = product.categoryName ? ` iz kategorije ${product.categoryName}` : ''
  return soon
    ? `${who}${where}. Pogledajte cenu i sastav u prodavnici zdrave hrane UNA iz Kragujevca. Online poručivanje uskoro.`
    : `${who}${where}. Poručite online iz prodavnice zdrave hrane UNA u Kragujevcu, uz plaćanje pouzećem.`
}

/** Kratka pauza prodavnice ne sme da zameni proizvod u pretraživaču. */
const UNAVAILABLE: Metadata = { title: 'Proizvod', robots: { index: false, follow: true } }

export async function generateMetadata({ params }: ProductPageProps): Promise<Metadata> {
  const slug = params.slug
  if (!isValidSlug(slug) || !isShopConfigured()) return UNAVAILABLE
  let product: PublicProduct | null = null
  try {
    product = await getProductBySlug(slug)
  } catch {
    return UNAVAILABLE
  }
  if (!product) return { title: 'Proizvod nije pronađen', robots: { index: false, follow: true } }

  const url = productUrl(product.slug)
  const settings = await getPublicSettings().catch(() => null)
  const description = metaDescription(product.description || fallbackDescription(product, opensSoon(settings)))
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
  if (loaded.kind === 'missing') {
    // artikal je promenio naziv u adresi: stari linkovi i pretraživači idu na novu
    if (loaded.movedTo) permanentRedirect(productUrl(loaded.movedTo))
    notFound()
  }

  const { product, settings } = loaded
  const [paired, alternatives, sku] = await Promise.all([
    getCartAddOns([product.id], !product.pickupOnly).catch((): PublicProduct[] => []),
    getPriceAlternatives(product).catch(() => ({ lower: [], higher: [] })),
    getProductSku(product.id).catch((): string | null => null),
  ])

  const discount = discountPercent(product.price, product.compareAtPrice)
  const stock = STOCK[product.stockStatus]
  const base = basePriceLabel(product)
  const crumbs: BreadcrumbItem[] = [{ label: 'Prodavnica', href: SHOP_BASE }]
  if (product.categorySlug && product.categoryName) {
    crumbs.push({ label: product.categoryName, href: categoryUrl(product.categorySlug) })
  }
  crumbs.push({ label: product.name })

  return (
    <div className="container-shop pb-16 lg:pb-0 lg:pt-6">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString([productJsonLd(product, sku, product.barcode, settings.storeOpen), breadcrumbJsonLd(crumbs, productUrl(product.slug))]) }} />
      <Breadcrumbs items={crumbs} className="hidden lg:block" />

      <div
        className="lg:mt-5 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:gap-12"
        data-testid="shop-product"
        data-product-id={product.id}
      >
        <div className="lg:sticky lg:top-[100px] lg:self-start">
          <div className="relative -mx-4 sm:-mx-6 lg:mx-0">
            <ProductImage
              imageId={product.imageId}
              name={product.name}
              tone={product.categoryTone}
              icon={product.categoryIcon}
              unit={product.unit}
              brand={product.brand}
              variant="m"
              eager
              className={`h-[min(38svh,400px)] w-full rounded-b-[28px] lg:h-[min(62vh,600px)] lg:rounded-[32px] ${product.stockStatus === 'nema' ? 'opacity-70 grayscale' : ''}`}
              imgClassName="object-contain"
            />
            {discount !== null ? (
              <span className="absolute left-4 top-4 rounded-full bg-rose-600 px-3 py-1 font-sans text-sm font-extrabold text-white">Akcija −{discount}%</span>
            ) : null}
            {product.imageId ? null : (
              <span className="absolute bottom-2.5 right-4 font-sans text-[11px] font-semibold text-forest-900/45">Ilustracija</span>
            )}
          </div>
        </div>

        <div className="min-w-0 pt-4 lg:pt-1">
          <StoreBanner settings={settings} className="mb-3" />
          {product.brand ? <p className="font-sans text-[13px] font-bold text-leaf-700">{product.brand}</p> : null}
          <h1 className="break-words font-display text-[23px] font-semibold leading-tight text-forest-900 text-balance lg:text-[38px]">{keepUnits(product.name)}</h1>

          <div className="mt-2 flex flex-wrap items-baseline gap-x-2.5 gap-y-1 font-sans lg:mt-4">
            <p className={`text-[28px] font-extrabold leading-none tracking-tight tabular-nums lg:text-4xl ${discount !== null ? 'text-rose-700' : 'text-forest-900'}`}>
              <span data-testid="shop-product-price">{formatRsd(product.price)}</span>
              {product.unit === 'kg' ? <span className="ml-1 text-base font-bold text-forest-800/60">/kg</span> : null}
            </p>
            {discount !== null && product.compareAtPrice !== null ? (
              <del className="text-base font-semibold text-forest-800/50">
                <span className="sr-only">Prethodna cena: </span>
                {formatRsd(product.compareAtPrice)}
              </del>
            ) : null}
            {base ? <span className="text-sm font-semibold text-forest-800/60">{base}</span> : null}
          </div>
          {discount !== null && product.promotionUntil ? (
            <p className="mt-1.5 font-sans text-sm font-semibold text-rose-700">Akcija važi do {formatDate(product.promotionUntil)}</p>
          ) : null}

          <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-2 font-sans text-[13px] font-bold">
            <span className={`inline-flex items-center gap-1.5 ${stock.text}`} data-testid="shop-product-stock">
              <span className={`h-2 w-2 shrink-0 rounded-full ${stock.dot}`} aria-hidden="true" />
              {stock.label}
            </span>
            {product.tags.map((tag) => (
              <span key={tag} className="rounded-full bg-leaf-100 px-2.5 py-1 text-xs text-leaf-800">
                {tagLabel(tag)}
              </span>
            ))}
          </div>

          {product.pickupOnly ? (
            <p className="mt-3 flex items-start gap-3 rounded-2xl bg-sky-50 px-4 py-3 font-sans text-sm leading-snug text-sky-950" data-testid="shop-pickup-only">
              <Store className="mt-0.5 h-[18px] w-[18px] shrink-0 text-sky-700" aria-hidden="true" />
              Ovaj artikal ne šaljemo kurirom. {settings.storeOpen ? 'Možete ga poručiti i preuzeti u radnji.' : 'Možete ga kupiti u radnji.'}
            </p>
          ) : null}

          <div className="mt-4 lg:mt-7">
            {product.stockStatus === 'nema' ? <NotifyWhenBack productId={product.id} /> : <ProductPurchase product={product} />}
          </div>

          <div className="mt-5 lg:mt-8">
            <ProductFacts product={product} settings={settings} />
          </div>
          {product.categorySlug && product.categoryName ? (
            <Link
              href={categoryUrl(product.categorySlug)}
              className="mt-3 flex min-h-[48px] items-center justify-center rounded-full font-sans text-sm font-bold text-leaf-700 lg:hidden"
            >
              Sve iz kategorije {product.categoryName}
            </Link>
          ) : null}
        </div>
      </div>

      <ProductShelf id="dopune" title="Dobro ide uz ovaj proizvod" products={paired} scope="related" className="mt-6 lg:mt-14" />
      <div className="lg:grid lg:grid-cols-2 lg:gap-x-12">
        <ProductShelf id="povoljnije" title="Povoljniji izbor" products={alternatives.lower} scope="related" half className="mt-7 min-w-0 lg:mt-12" />
        <ProductShelf id="skuplje" title="Viši cenovni rang" products={alternatives.higher} scope="related" half className="mt-7 min-w-0 lg:mt-12" />
      </div>
    </div>
  )
}
