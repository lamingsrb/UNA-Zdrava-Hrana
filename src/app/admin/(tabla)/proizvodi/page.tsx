// Kontrolna tabla — lista proizvoda (?q=, ?kategorija=<id>|bez, ?status=aktivni|neaktivni,
// ?foto=sa|bez, ?istaknuto=1, ?sort=, ?strana=). Prva strana se čita na serveru.
import type { Metadata } from 'next'
import Link from 'next/link'
import { Camera, FileSpreadsheet, ListChecks, Plus } from 'lucide-react'
import { CatalogUnavailable } from '@/components/admin/katalog/CatalogUnavailable'
import { ProductsScreen } from '@/components/admin/katalog/ProductsScreen'
import { catalogAccess, logCatalogError } from '@/components/admin/katalog/guard'
import {
  CATALOG_IMPORT_PATH,
  NEW_PRODUCT_PATH,
  PRODUCTS_PATH,
  QUICK_PHOTO_PATH,
  adminProductQueryString,
  parseAdminProductQuery,
  searchParamsGetter,
  withQueryString,
  type AdminCategory,
  type AdminProductListResult,
} from '@/components/admin/katalog/shared'
import { AdminPageHeader, buttonClasses } from '@/components/admin/ui'
import { listAdminCategories, listAdminProducts } from '@/lib/shop/admin/catalog-admin'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Proizvodi',
}

export default async function AdminProductsPage({
  searchParams,
}: {
  searchParams: { [key: string]: string | string[] | undefined }
}) {
  const access = await catalogAccess()
  if (access.status === 'blocked') return null

  const query = parseAdminProductQuery(searchParamsGetter(searchParams))
  let initial: AdminProductListResult | null = null
  let categories: AdminCategory[] = []
  if (access.status === 'ok') {
    try {
      const loaded = await Promise.all([listAdminProducts(query), listAdminCategories()])
      initial = loaded[0]
      categories = loaded[1]
    } catch (err) {
      logCatalogError('lista proizvoda', err)
      initial = null
    }
  }

  return (
    <>
      <AdminPageHeader
        title="Proizvodi"
        actions={
          <>
            <Link href="/admin/proizvodi/provera" className={buttonClasses('secondary', 'md', 'max-sm:!px-3')}>
              <ListChecks className="h-4 w-4 max-sm:hidden" aria-hidden="true" />
              Za odluku
            </Link>
            <Link href={QUICK_PHOTO_PATH} className={buttonClasses('secondary', 'md', 'max-sm:!px-3')}>
              <Camera className="h-4 w-4 max-sm:hidden" aria-hidden="true" />
              Slikaj
            </Link>
            <Link href={CATALOG_IMPORT_PATH} className={buttonClasses('secondary', 'md', 'max-sm:!px-3')} data-testid="admin-catalog-link">
              <FileSpreadsheet className="h-4 w-4 max-sm:hidden" aria-hidden="true" />
              Katalog<span className="-ml-1 max-sm:sr-only"> dobavljača</span>
            </Link>
            <Link href={NEW_PRODUCT_PATH} className={buttonClasses('primary')}>
              <Plus className="h-4 w-4" aria-hidden="true" />
              Nov
            </Link>
          </>
        }
      />
      {initial ? (
        <ProductsScreen initial={initial} initialQuery={query} categories={categories} />
      ) : (
        <CatalogUnavailable retryHref={withQueryString(PRODUCTS_PATH, adminProductQueryString(query))} />
      )}
    </>
  )
}
