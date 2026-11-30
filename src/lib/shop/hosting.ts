// Online prodavnica radi na svom domenu (server prodavnice), a sajt i blog ostaju na Vercelu.
//
// - NEXT_PUBLIC_SHOP_ORIGIN: javna adresa prodavnice (npr. https://prodavnica.unazdravahrana.com),
//   postavlja se i na Vercelu i na serveru prodavnice. Bez nje je sve na jednom mestu (razvoj, e2e).
// - NEXT_PUBLIC_SITE_URL: adresa OVE instance; na serveru prodavnice je to adresa prodavnice.
// - NEXT_PUBLIC_MAIN_SITE_ORIGIN: adresa sajta za linkove iz prodavnice (podrazumevano unazdravahrana.com).
//
// Vrednosti se ugrađuju pri build-u (NEXT_PUBLIC_), pa važe i u komponentama u pregledaču.
// Preusmerenja između dva domena su u hosting-redirects.js (koristi ih next.config.js).

export interface Hosting {
  /** ova instanca je samo prodavnica, a sajt je na drugom domenu */
  isShopHost: boolean
  /** ova instanca je sajt, a prodavnica je na drugom domenu */
  isSiteHost: boolean
  shopOrigin: string
  mainSiteOrigin: string
}

const DEFAULT_MAIN_SITE = 'https://unazdravahrana.com'

function originOf(value: string | undefined): string {
  return (value || '').trim().replace(/\/+$/, '')
}

export function resolveHosting(env: { shopOrigin?: string; ownOrigin?: string; mainSiteOrigin?: string }): Hosting {
  const shopOrigin = originOf(env.shopOrigin)
  const ownOrigin = originOf(env.ownOrigin) || DEFAULT_MAIN_SITE
  const mainSiteOrigin = originOf(env.mainSiteOrigin) || DEFAULT_MAIN_SITE
  const isShopHost = shopOrigin !== '' && ownOrigin === shopOrigin
  return { isShopHost, isSiteHost: shopOrigin !== '' && !isShopHost, shopOrigin, mainSiteOrigin }
}

export const HOSTING: Hosting = resolveHosting({
  shopOrigin: process.env.NEXT_PUBLIC_SHOP_ORIGIN,
  ownOrigin: process.env.NEXT_PUBLIC_SITE_URL,
  mainSiteOrigin: process.env.NEXT_PUBLIC_MAIN_SITE_ORIGIN,
})

/** Link ka prodavnici (/prodavnica…): na sajtu vodi na domen prodavnice. */
export function shopHref(path: string, hosting: Hosting = HOSTING): string {
  return hosting.isSiteHost ? hosting.shopOrigin + path : path
}

/** Link ka sajtu (/, /blog, /#kontakt…): u prodavnici vodi na domen sajta. */
export function siteHref(path: string, hosting: Hosting = HOSTING): string {
  return hosting.isShopHost ? hosting.mainSiteOrigin + path : path
}
