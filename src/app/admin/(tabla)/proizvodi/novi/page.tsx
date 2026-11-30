// Kontrolna tabla — novi proizvod.
import type { Metadata } from 'next'
import { CatalogUnavailable } from '@/components/admin/katalog/CatalogUnavailable'
import { ProductEditor } from '@/components/admin/katalog/ProductEditor'
import { catalogAccess, logCatalogError } from '@/components/admin/katalog/guard'
import { NEW_PRODUCT_PATH, type AdminCategory } from '@/components/admin/katalog/shared'
import { listAdminCategories } from '@/lib/shop/admin/catalog-admin'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Novi proizvod',
}

export default async function NewProductPage() {
  const access = await catalogAccess()
  if (access.status === 'blocked') return null
  if (access.status === 'unavailable') return <CatalogUnavailable retryHref={NEW_PRODUCT_PATH} />

  let categories: AdminCategory[]
  try {
    categories = await listAdminCategories()
  } catch (err) {
    logCatalogError('kategorije za novi proizvod', err)
    return <CatalogUnavailable retryHref={NEW_PRODUCT_PATH} />
  }
  return <ProductEditor product={null} categories={categories} />
}
