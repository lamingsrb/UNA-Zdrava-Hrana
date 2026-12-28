// Putanje prodavnice (bezbedno i za klijent i za server).

export const SHOP_BASE = '/prodavnica'

export function productUrl(slug: string): string {
  return `${SHOP_BASE}/proizvod/${slug}`
}

export function categoryUrl(slug: string): string {
  return `${SHOP_BASE}/kategorija/${slug}`
}

export function searchUrl(query: string): string {
  return `${SHOP_BASE}?q=${encodeURIComponent(query)}`
}

export const CATEGORIES_URL = `${SHOP_BASE}/kategorije`
export const CART_URL = `${SHOP_BASE}/korpa`
export const CHECKOUT_URL = `${SHOP_BASE}/porudzbina`
export const ACCOUNT_URL = `${SHOP_BASE}/nalog`

/** Stranica za praćenje porudžbine (token je deo linka — bez njega se ne otvara). */
export function orderTrackingUrl(code: number, token: string): string {
  return `${SHOP_BASE}/porudzbina/${code}?t=${encodeURIComponent(token)}`
}

/** Putanja praćenja bez tokena (na nju middleware preusmerava posle čuvanja tokena u kolačiću). */
export function orderTrackingPath(code: number | string): string {
  return `${SHOP_BASE}/porudzbina/${code}`
}

/**
 * Kolačić u kome middleware čuva token praćenja (httpOnly, samo za putanju te porudžbine),
 * da token ne ostane u adresi stranice, istoriji pregledača ni u analitici.
 */
export function trackingCookieName(code: number | string): string {
  return `una_pracenje_${code}`
}

/** t = sličica 360 px, m = glavna 800 px (webp, keš godinu dana). */
export function productImageUrl(imageId: string, variant: 't' | 'm' = 'm'): string {
  return `/api/prodavnica/slika/${imageId}?v=${variant}`
}

export const LEGAL_LINKS = [
  { href: `${SHOP_BASE}/uslovi`, label: 'Uslovi kupovine' },
  { href: `${SHOP_BASE}/dostava`, label: 'Dostava' },
  { href: `${SHOP_BASE}/povrat`, label: 'Povraćaj i reklamacije' },
  { href: `${SHOP_BASE}/privatnost`, label: 'Privatnost' },
]
