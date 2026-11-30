// Strane online prodavnice za sitemap: početna prodavnice, kategorije i artikli.
// Ako baza nije dostupna (npr. build bez baze), ostaje samo početna, umesto da sitemap padne.
import type { MetadataRoute } from 'next'
import { SITE_URL } from '@/lib/site'
import { getSitemapEntries } from './catalog'
import { isShopConfigured } from './db'
import { SHOP_BASE, categoryUrl, productUrl } from './urls'

export async function shopSitemapEntries(): Promise<MetadataRoute.Sitemap> {
  const home: MetadataRoute.Sitemap = [
    {
      url: `${SITE_URL}${SHOP_BASE}`,
      lastModified: new Date(),
      changeFrequency: 'daily',
      priority: 0.9,
    },
  ]
  if (!isShopConfigured()) return home
  try {
    const { products, categories } = await getSitemapEntries()
    const categoryEntries: MetadataRoute.Sitemap = categories.map((slug) => ({
      url: `${SITE_URL}${categoryUrl(slug)}`,
      changeFrequency: 'weekly',
      priority: 0.7,
    }))
    const productEntries: MetadataRoute.Sitemap = products.map((p) => ({
      url: `${SITE_URL}${productUrl(p.slug)}`,
      lastModified: new Date(p.updatedAt),
      changeFrequency: 'weekly',
      priority: 0.6,
    }))
    return [...home, ...categoryEntries, ...productEntries]
  } catch (err) {
    console.warn('[sitemap] artikli prodavnice nisu dodati:', err instanceof Error ? err.message : err)
    return home
  }
}
