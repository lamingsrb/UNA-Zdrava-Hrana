// Kontrolna tabla — kategorije kataloga (redosled, izgled, vidljivost).
import type { Metadata } from 'next'
import { CatalogUnavailable } from '@/components/admin/katalog/CatalogUnavailable'
import { CategoriesScreen } from '@/components/admin/katalog/CategoriesScreen'
import { catalogAccess, logCatalogError } from '@/components/admin/katalog/guard'
import { CATEGORIES_PATH, type AdminCategoryListResult } from '@/components/admin/katalog/shared'
import { countUncategorizedProducts, listAdminCategories } from '@/lib/shop/admin/catalog-admin'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Kategorije',
}

export default async function CategoriesPage() {
  const access = await catalogAccess()
  if (access.status === 'blocked') return null
  if (access.status === 'unavailable') return <CatalogUnavailable retryHref={CATEGORIES_PATH} />

  let initial: AdminCategoryListResult
  try {
    const loaded = await Promise.all([listAdminCategories(), countUncategorizedProducts()])
    initial = { categories: loaded[0], uncategorized: loaded[1] }
  } catch (err) {
    logCatalogError('kategorije', err)
    return <CatalogUnavailable retryHref={CATEGORIES_PATH} />
  }
  return <CategoriesScreen initial={initial} />
}
