// Strukturirani podaci (schema.org Product) za stranicu artikla. Bez 'use client' — samo serverske stranice.
import { SITE_URL, site } from '@/lib/site'
import { productImageUrl, productUrl } from '@/lib/shop/urls'
import type { PublicProduct, StockStatus } from '@/lib/shop/types'
import type { BreadcrumbItem } from './Breadcrumbs'

const AVAILABILITY: Record<StockStatus, string> = {
  na_stanju: 'https://schema.org/InStock',
  malo: 'https://schema.org/LimitedAvailability',
  nema: 'https://schema.org/OutOfStock',
}

/** Dok se online ne prodaje, artikal koji je na stanju može da se kupi samo u radnji. */
const IN_STORE_ONLY = 'https://schema.org/InStoreOnly'

/** Apsolutna adresa na sajtu (bez duple kose crte). */
export function absoluteUrl(path: string): string {
  return `${SITE_URL.replace(/\/+$/, '')}${path}`
}

/** Ispravan EAN-8, EAN-13 ili UPC. Šifre koje je radnja sama napravila (počinju sa 2) nisu javni barkod. */
export function publicBarcode(raw: string | null): string | null {
  if (!raw || !/^(\d{8}|\d{12}|\d{13})$/.test(raw) || (raw.length !== 12 && raw.charAt(0) === '2')) return null
  const digits = raw.split('').map(Number)
  const check = digits.pop() as number
  const sum = digits.reverse().reduce((total, digit, index) => total + digit * (index % 2 === 0 ? 3 : 1), 0)
  return (10 - (sum % 10)) % 10 === check ? raw : null
}

export function breadcrumbJsonLd(items: BreadcrumbItem[], ownUrl: string): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, index) => ({ '@type': 'ListItem', position: index + 1, name: item.label, item: absoluteUrl(item.href || ownUrl) })),
  }
}

export function productJsonLd(product: PublicProduct, sku: string | null, barcode: string | null = null, storeOpen = true): Record<string, unknown> {
  const url = absoluteUrl(productUrl(product.slug))
  const data: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.name,
    url,
  }
  if (sku) data.sku = sku
  const gtin = publicBarcode(barcode)
  if (gtin) data.gtin = gtin
  if (product.brand) data.brand = { '@type': 'Brand', name: product.brand }
  if (product.imageId) data.image = absoluteUrl(productImageUrl(product.imageId, 'm'))
  if (product.description) data.description = product.description.slice(0, 1000)
  if (product.categoryName) data.category = product.categoryName

  const offer: Record<string, unknown> = {
    '@type': 'Offer',
    price: product.price,
    priceCurrency: 'RSD',
    availability: storeOpen || product.stockStatus === 'nema' ? AVAILABILITY[product.stockStatus] : IN_STORE_ONLY,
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
