import { expect, test } from '@playwright/test'
import { resolveHosting, shopHref, siteHref } from '../../src/lib/shop/hosting'
import { shopHostingRedirects, shopHostingRewrites } from '../../src/lib/shop/hosting-redirects'

// Čiste funkcije, bez pregledača: linkovi i preusmerenja kad je prodavnica na svom domenu.
const SHOP = 'https://prodavnica.unazdravahrana.com'
const MAIN = 'https://unazdravahrana.com'

test.describe('prodavnica na svom domenu', () => {
  test('bez adrese prodavnice sve je na jednom mestu', () => {
    const h = resolveHosting({})
    expect(h.isShopHost || h.isSiteHost).toBe(false)
    expect(shopHref('/prodavnica', h)).toBe('/prodavnica')
    expect(siteHref('/blog', h)).toBe('/blog')
    expect(shopHostingRedirects({})).toEqual([])
    expect(shopHostingRewrites({})).toEqual([])
  })

  test('sajt šalje prodavnicu, Pult i Kontrolnu tablu na domen prodavnice', () => {
    const h = resolveHosting({ shopOrigin: SHOP + '/' })
    expect(h.isSiteHost).toBe(true)
    expect(shopHref('/prodavnica/korpa', h)).toBe(SHOP + '/prodavnica/korpa')
    expect(siteHref('/#kontakt', h)).toBe('/#kontakt')
    const r = shopHostingRedirects({ NEXT_PUBLIC_SHOP_ORIGIN: SHOP })
    expect(r).toContainEqual({ source: '/prodavnica/:path*', destination: SHOP + '/prodavnica/:path*', permanent: false })
    expect(r).toContainEqual({ source: '/admin', destination: SHOP + '/admin', permanent: false })
    expect(r).toContainEqual({ source: '/api/admin/:path*', destination: SHOP + '/api/admin/:path*', permanent: false })
    expect(r.some((x) => x.source === '/' || x.source.startsWith('/blog'))).toBe(false)
    expect(shopHostingRewrites({ NEXT_PUBLIC_SHOP_ORIGIN: SHOP })).toEqual([])
  })

  test('domen prodavnice vraća strane sajta na sajt', () => {
    const h = resolveHosting({ shopOrigin: SHOP, ownOrigin: SHOP, mainSiteOrigin: MAIN })
    expect(h.isShopHost).toBe(true)
    expect(shopHref('/prodavnica', h)).toBe('/prodavnica')
    expect(siteHref('/blog', h)).toBe(MAIN + '/blog')
    const r = shopHostingRedirects({ NEXT_PUBLIC_SHOP_ORIGIN: SHOP, NEXT_PUBLIC_SITE_URL: SHOP })
    expect(r[0]).toEqual({
      source: '/:path*',
      has: [
        { type: 'host', value: 'prodavnica\\.unazdravahrana\\.com' },
        { type: 'header', key: 'x-forwarded-proto', value: 'http' },
      ],
      destination: SHOP + '/:path*',
      permanent: false,
    })
    expect(r).toContainEqual({ source: '/', destination: '/prodavnica', permanent: false })
    expect(r).toContainEqual({ source: '/blog/:path*', destination: MAIN + '/blog/:path*', permanent: false })
    expect(r.some((x) => x.source.startsWith('/prodavnica') || x.source.startsWith('/api/'))).toBe(false)
    expect(shopHostingRewrites({ NEXT_PUBLIC_SHOP_ORIGIN: SHOP, NEXT_PUBLIC_SITE_URL: SHOP })).toEqual([
      { source: '/sitemap.xml', destination: '/prodavnica/sitemap.xml' },
    ])
  })

  test('lokalni HTTP režim prodavnice ostaje dostupan bez preusmerenja na HTTPS', () => {
    const localShop = 'http://localhost:3000'
    const redirects = shopHostingRedirects({ NEXT_PUBLIC_SHOP_ORIGIN: localShop, NEXT_PUBLIC_SITE_URL: localShop })
    expect(redirects.some((redirect) => redirect.source === '/:path*')).toBe(false)
  })
})
