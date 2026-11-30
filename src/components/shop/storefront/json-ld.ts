// Strukturirani podaci (schema.org Product) za stranicu artikla. Bez 'use client' — samo serverske stranice.
import { SITE_URL, site } from '@/lib/site'
import { productImageUrl, productUrl } from '@/lib/shop/urls'
import type { PublicProduct, StockStatus } from '@/lib/shop/types'

const AVAILABILITY: Record<StockStatus, string> = {
  na_stanju: 'https://schema.org/InStock',
  malo: 'https://schema.org/LimitedAvailability',
  nema: 'https://schema.org/OutOfStock',
}

/** Apsolutna adresa na sajtu (bez duple kose crte). */
export function absoluteUrl(path: string): string {
  return `${SITE_URL.replace(/\/+$/, '')}${path}`
}

export function productJsonLd(product: PublicProduct, sku: string | null): Record<string, unknown> {
  const url = absoluteUrl(productUrl(product.slug))
  const data: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    url,
  }
  if (sku) data.sku = sku
  if (product.brand) data.brand = { '@type': 'Brand', name: product.brand }
  if (product.imageId) data.image = absoluteUrl(productImageUrl(product.imageId, 'm'))
  if (product.description) data.description = product.description.slice(0, 1000)
  if (product.categoryName) data.category = product.categoryName

  const offer: Record<string, unknown> = {
    '@type': 'Offer',
    price: product.price,
    priceCurrency: 'RSD',
    availability: AVAILABILITY[product.stockStatus],
    itemCondition: 'https://schema.org/NewCondition',
    url,
    seller: { '@type': 'Organization', name: site.name },
  }
  if (product.unit === 'kg') {
    // cena je po kilogramu
    offer.priceSpecification = {
      '@type': 'UnitPriceSpecification',
      price: product.price,
      priceCurrency: 'RSD',
      referenceQuantity: { '@type': 'QuantitativeValue', value: 1, unitCode: 'KGM' },
    }
  }
  data.offers = offer
  return data
}

/** JSON za <script type="application/ld+json"> — "<" se escapuje da sadržaj ne zatvori tag. */
export function jsonLdString(data: unknown): string {
  return JSON.stringify(data).replace(/</g, '\\u003c')
}
