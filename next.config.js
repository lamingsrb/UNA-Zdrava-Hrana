/** @type {import('next').NextConfig} */

// Privatne strane prodavnice (osoblje, korpa/porudžbina, nalog kupca) ne idu u pretragu
// i ne smeju da se ugrađuju u tuđe stranice.
const PRIVATE_PAGE_HEADERS = [
  { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
  { key: 'X-Frame-Options', value: 'DENY' },
  { key: 'Referrer-Policy', value: 'same-origin' },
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
      ...PRIVATE_PAGES.map((source) => ({ source, headers: PRIVATE_PAGE_HEADERS })),
      {
        source: '/api/:path*',
        headers: [
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
        ],
      },
    ]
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
    ]
  },
}

module.exports = nextConfig
