import type { MetadataRoute } from 'next'

export const dynamic = 'force-static'

export function GET() {
  const manifest: MetadataRoute.Manifest = {
    id: '/prodavnica',
    name: 'UNA Zdrava Hrana · Online prodavnica',
    short_name: 'UNA Prodavnica',
    start_url: '/prodavnica',
    scope: '/prodavnica',
    display: 'standalone',
    lang: 'sr-Latn',
    background_color: '#faf8ef',
    theme_color: '#205339',
    icons: [
      { src: '/una-logo-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/una-logo-512.png', sizes: '512x512', type: 'image/png' },
    ],
  }
  return Response.json(manifest, { headers: { 'Content-Type': 'application/manifest+json' } })
}
