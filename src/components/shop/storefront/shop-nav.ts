// Koje strane imaju donju navigaciju, a koje svoju traku radnje („Dodaj u korpu", „Poručite").
// Bez 'use client' — čiste funkcije za zaglavlje, donju traku i okvir.
import { ACCOUNT_URL, CART_URL, CATEGORIES_URL, CHECKOUT_URL, SHOP_BASE } from '@/lib/shop/urls'

const PRODUCT_PREFIX = `${SHOP_BASE}/proizvod/`
const CATEGORY_PREFIX = `${SHOP_BASE}/kategorija/`

/** Obrazac porudžbine (ne i strana praćenja): bez menija koji bi kupca odvukao. */
export function isCheckoutPage(pathname: string): boolean {
  return pathname === CHECKOUT_URL
}

/** Strane sa trakom radnje na dnu ekrana; tu se donja navigacija ne prikazuje. */
export function hasActionBar(pathname: string): boolean {
  return pathname === CHECKOUT_URL || pathname.indexOf(PRODUCT_PREFIX) === 0
}

/** Početne strane kartica: tu stoji znak radnje, a ne dugme „nazad". */
export function isTabRoot(pathname: string): boolean {
  return pathname === SHOP_BASE || pathname === CATEGORIES_URL || pathname === ACCOUNT_URL
}

/** Slug otvorene kategorije ili prazno. Slugovi su ASCII, pa adresu ne treba dekodirati. */
export function openCategory(pathname: string): string {
  return pathname.indexOf(CATEGORY_PREFIX) === 0 ? pathname.slice(CATEGORY_PREFIX.length).split('/')[0] : ''
}

/** Kuda vodi „nazad" kada kupac nije došao iz prodavnice (link iz poruke, pretraživač). */
export function parentPath(pathname: string): string {
  if (pathname.indexOf(CATEGORY_PREFIX) === 0) return CATEGORIES_URL
  if (pathname === CHECKOUT_URL) return CART_URL
  if (pathname.indexOf(`${ACCOUNT_URL}/`) === 0) return ACCOUNT_URL
  return SHOP_BASE
}
