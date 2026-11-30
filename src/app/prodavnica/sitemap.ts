import type { MetadataRoute } from 'next'
import { shopSitemapEntries } from '@/lib/shop/sitemap-entries'

// Sitemap domena prodavnice: tamo se /sitemap.xml (na njega pokazuje robots.txt) interno preusmerava
// ovde (src/lib/shop/hosting-redirects.js). Artikli se čitaju iz baze pri svakom zahtevu, pa je
// spisak svež i kad se prodavnica retko ponovo postavlja.
export const dynamic = 'force-dynamic'

export default function sitemap(): Promise<MetadataRoute.Sitemap> {
  return shopSitemapEntries()
}
