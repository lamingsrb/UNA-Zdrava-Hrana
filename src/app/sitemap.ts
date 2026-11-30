import type { MetadataRoute } from 'next'
import { listPosts } from '@/lib/blog'
import { listRecipes } from '@/lib/recipes'
import { getSitemapEntries } from '@/lib/shop/catalog'
import { isShopConfigured } from '@/lib/shop/db'
import { categoryUrl, productUrl } from '@/lib/shop/urls'
import { SITE_URL } from '@/lib/site'

// Artikli i kategorije online prodavnice. Sitemap se generiše pri svakom deploy-u (blog objavljuje
// više puta dnevno), pa je spisak artikala svež; ako baza tada nije dostupna, sitemap ostaje bez njih
// umesto da build padne.
async function shopEntries(): Promise<MetadataRoute.Sitemap> {
  if (!isShopConfigured()) return []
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
    return [...categoryEntries, ...productEntries]
  } catch (err) {
    console.warn('[sitemap] artikli prodavnice nisu dodati:', err instanceof Error ? err.message : err)
    return []
  }
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // Blog postovi — lastmod iz frontmatter `date` polja (server-side fs read)
  const posts = listPosts()

  const postEntries: MetadataRoute.Sitemap = posts.map((post) => ({
    url: `${SITE_URL}/blog/${post.slug}`,
    lastModified: new Date(post.date),
    changeFrequency: 'monthly',
    priority: 0.7,
  }))

  // Recepti — isti princip kao blog (content/recepti)
  const recipes = listRecipes()

  const recipeEntries: MetadataRoute.Sitemap = recipes.map((recipe) => ({
    url: `${SITE_URL}/recepti/${recipe.slug}`,
    lastModified: new Date(recipe.date),
    changeFrequency: 'monthly',
    priority: 0.7,
  }))

  return [
    {
      url: SITE_URL,
      lastModified: new Date(),
      changeFrequency: 'monthly',
      priority: 1,
    },
    {
      url: `${SITE_URL}/blog`,
      // index se menja kad god izađe nov post
      lastModified: posts.length > 0 ? new Date(posts[0].date) : new Date(),
      changeFrequency: 'daily',
      priority: 0.8,
    },
    {
      url: `${SITE_URL}/recepti`,
      // index se menja kad god izađe nov recept
      lastModified: recipes.length > 0 ? new Date(recipes[0].date) : new Date(),
      changeFrequency: 'daily',
      priority: 0.8,
    },
    {
      // online prodavnica — kategorije i artikli su na kraju liste (shopEntries)
      url: `${SITE_URL}/prodavnica`,
      lastModified: new Date(),
      changeFrequency: 'daily',
      priority: 0.9,
    },
    ...postEntries,
    ...recipeEntries,
    ...(await shopEntries()),
  ]
}
