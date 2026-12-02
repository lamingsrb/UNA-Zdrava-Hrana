// Preusmerenja kad je online prodavnica na svom domenu (vidi hosting.ts). Koristi ih next.config.js
// pri build-u, a proverava tests/e2e/09-hosting.spec.ts.
// - sajt (Vercel): prodavnica, Pult, Kontrolna tabla i njihovi API-ji idu na domen prodavnice;
// - server prodavnice: početna vodi u prodavnicu, a blog, recepti i ostale strane sajta idu na sajt.
// Bez NEXT_PUBLIC_SHOP_ORIGIN sve je na jednom mestu i preusmerenja nema (razvoj, e2e).
// Privremena (307) su namerno: adresa prodavnice može da se promeni, a trajna bi ostala u pregledačima.

const DEFAULT_MAIN_SITE = 'https://unazdravahrana.com'

const SHOP_PATHS = [
  '/prodavnica',
  '/prodavnica/:path*',
  '/pult',
  '/pult/:path*',
  '/admin',
  '/admin/:path*',
  '/api/prodavnica/:path*',
  '/api/pult/:path*',
  '/api/admin/:path*',
]

const SITE_PATHS = [
  '/blog',
  '/blog/:path*',
  '/recepti',
  '/recepti/:path*',
  '/rss.xml',
  '/_stats/:path*',
  '/llms.txt',
  '/llms-full.txt',
  '/ai.txt',
]

function originOf(value) {
  return String(value || '').trim().replace(/\/+$/, '')
}

function shopHostingRedirects(env) {
  const shop = originOf(env.NEXT_PUBLIC_SHOP_ORIGIN)
  if (!shop) return []
  const own = originOf(env.NEXT_PUBLIC_SITE_URL) || DEFAULT_MAIN_SITE
  const main = originOf(env.NEXT_PUBLIC_MAIN_SITE_ORIGIN) || DEFAULT_MAIN_SITE
  if (own === shop) {
    const redirects = [{ source: '/', destination: '/prodavnica', permanent: false }]
    if (shop.startsWith('https://')) {
      const hostname = new URL(shop).hostname.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
      redirects.unshift({
        source: '/:path*',
        has: [
          { type: 'host', value: hostname },
          { type: 'header', key: 'x-forwarded-proto', value: 'http' },
        ],
        destination: shop + '/:path*',
        permanent: false,
      })
    }
    return redirects.concat(
      SITE_PATHS.map((source) => ({ source, destination: main + source, permanent: false })),
    )
  }
  return SHOP_PATHS.map((source) => ({ source, destination: shop + source, permanent: false }))
}

// Na domenu prodavnice /sitemap.xml (na njega pokazuje robots.txt) služi sitemap prodavnice iz baze.
function shopHostingRewrites(env) {
  const shop = originOf(env.NEXT_PUBLIC_SHOP_ORIGIN)
  const own = originOf(env.NEXT_PUBLIC_SITE_URL) || DEFAULT_MAIN_SITE
  if (!shop || own !== shop) return []
  return [{ source: '/sitemap.xml', destination: '/prodavnica/sitemap.xml' }]
}

module.exports = { shopHostingRedirects, shopHostingRewrites, SHOP_PATHS, SITE_PATHS }
