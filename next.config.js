/** @type {import('next').NextConfig} */

const { shopHostingRedirects, shopHostingRewrites } = require('./src/lib/shop/hosting-redirects')

// Privatne strane prodavnice (osoblje, korpa/porudžbina, nalog kupca) ne idu u pretragu
// i ne smeju da se ugrađuju u tuđe stranice.
const PRIVATE_PAGE_HEADERS = [
  { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'same-origin' },
]

// Sve strane prodavnice, Pulta i Kontrolne table: ništa sa tuđih adresa, bez ugradnje u tuđe strane.
// 'unsafe-inline' je potreban za skripte koje Next upisuje u stranu; adrese Cloudflare-a su za
// njihovo merenje poseta, koje ubacuje sam Cloudflare. Merenje poseta sajta (Umami i klikovi na
// kontakt) radi samo na stranama za kupce, a osoblje ga nema.
const csp = (analytics) =>
  [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline' https://static.cloudflareinsights.com${analytics ? ' https://unazdravahrana.com' : ''}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "media-src 'self' data: blob:",
    "font-src 'self' data:",
    `connect-src 'self' https://cloudflareinsights.com${analytics ? ' https://unazdravahrana.com https://us.i.posthog.com' : ''}`,
    "frame-src 'self' https://www.google.com https://maps.google.com",
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ')

const securityHeaders = (analytics) => [
  { key: 'Content-Security-Policy', value: csp(analytics) },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Permissions-Policy', value: 'camera=(self), geolocation=(), microphone=(), payment=(), usb=()' },
  { key: 'Strict-Transport-Security', value: 'max-age=15552000' },
]

const SECURED_PAGES = [
  ...['/prodavnica', '/prodavnica/:path*'].map((source) => ({ source, headers: securityHeaders(true) })),
  ...['/pult', '/pult/:path*', '/admin', '/admin/:path*'].map((source) => ({ source, headers: securityHeaders(false) })),
]

const PRIVATE_PAGES = [
  '/admin',
  '/admin/:path*',
  '/pult',
  '/pult/:path*',
  '/prodavnica/korpa',
  '/prodavnica/porudzbina',
  '/prodavnica/porudzbina/:path*',
  '/prodavnica/nalog',
  '/prodavnica/nalog/:path*',
]

const nextConfig = {
  reactStrictMode: true,
  images: {
    formats: ['image/avif', 'image/webp'],
  },
  async headers() {
    return [
      // 'unsafe-eval' treba samo razvojnom serveru (react-refresh), pa politika važi u izgradnji
      ...(process.env.NODE_ENV === 'production' ? SECURED_PAGES : []),
      ...PRIVATE_PAGES.map((source) => ({ source, headers: PRIVATE_PAGE_HEADERS })),
      {
        source: '/api/:path*',
        headers: [
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
        ],
      },
      // slike proizvoda su u JSON-LD i OG oznakama, pa pretraživači smeju da ih indeksiraju
      // (kasnije pravilo za isti ključ zaglavlja zamenjuje ono iz '/api/:path*')
      {
        source: '/api/prodavnica/slika/:path*',
        headers: [{ key: 'X-Robots-Tag', value: 'all' }],
      },
    ]
  },
  // na domenu prodavnice /sitemap.xml je sitemap prodavnice (src/lib/shop/hosting-redirects.js)
  async rewrites() {
    return { beforeFiles: shopHostingRewrites(process.env), afterFiles: [], fallback: [] }
  },
  // Kanonski domen je unazdravahrana.com — stari .vercel.app i www
  // se trajno preusmeravaju (SEO: bez dupliranog sadržaja)
  async redirects() {
    return [
      {
        source: '/:path*',
        has: [{ type: 'host', value: 'una-zdrava-hrana.vercel.app' }],
        destination: 'https://unazdravahrana.com/:path*',
        permanent: true,
      },
      {
        source: '/:path*',
        has: [{ type: 'host', value: 'www.unazdravahrana.com' }],
        destination: 'https://unazdravahrana.com/:path*',
        permanent: true,
      },
      // online prodavnica na svom domenu (src/lib/shop/hosting-redirects.js)
      ...shopHostingRedirects(process.env),
    ]
  },
}

module.exports = nextConfig
